import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { hmac, randomToken, safeEqual } from '../utils/crypto.js';
import { AppError, notFound } from '../utils/errors.js';

/**
 * Private object storage. Files are never served from a public path:
 * downloads go through short-lived signed URLs issued after an RBAC check.
 */
export interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
  signedUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): Promise<string>;
}

export function newStorageKey(prefix: string, ext: string): string {
  const d = new Date();
  return `${prefix}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${randomToken(18)}${ext}`;
}

/** A link to this API's own /files route, signed with HMAC-SHA256 and valid for a few minutes. */
function signedApiUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): string {
  const payload = {
    k: key,
    f: opts.filename,
    c: opts.contentType,
    e: Math.floor(Date.now() / 1000) + opts.ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${env.PUBLIC_API_URL}/api/v1/files/${encoded}.${hmac(env.FILE_URL_SECRET, encoded)}`;
}

class LocalStorage implements StorageDriver {
  private readonly root = path.resolve(env.STORAGE_LOCAL_DIR);

  private resolve(key: string): string {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true, mode: 0o700 });
    await fs.writeFile(full, body, { mode: 0o600 });
  }

  async get(key: string): Promise<Buffer> {
    return fs.readFile(this.resolve(key)).catch((err: NodeJS.ErrnoException) => {
      throw err.code === 'ENOENT' ? notFound('File') : err;
    });
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  async signedUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): Promise<string> {
    return signedApiUrl(key, opts);
  }
}

/**
 * Files kept in the database itself (GridFS: storage.files and storage.chunks). They last as long as
 * the rest of the data, every server instance sees them, and no other service or password is needed.
 */
export class DatabaseStorage implements StorageDriver {
  constructor(private readonly maxBytes = env.STORAGE_DB_MAX_MB * 1024 * 1024) {}

  /** Made per call: the connection is opened after this module loads and can be reopened later. */
  private bucket() {
    const db = mongoose.connection.db;
    if (!db) throw new Error('The database is not connected');
    return new mongoose.mongo.GridFSBucket(db, { bucketName: 'storage' });
  }

  private async usedBytes(): Promise<number> {
    const [row] = await mongoose.connection.db!.collection('storage.files').aggregate<{ bytes: number }>([{ $group: { _id: null, bytes: { $sum: '$length' } } }]).toArray();
    return row?.bytes ?? 0;
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    // The rest of the app shares this database: a full one would stop every write, not only uploads.
    if ((await this.usedBytes()) + body.length > this.maxBytes) {
      throw new AppError(507, 'STORAGE_FULL', 'HireFlow cannot store more files right now. Please try again later.');
    }
    const upload = this.bucket().openUploadStream(key, { metadata: { contentType } });
    await new Promise<void>((resolve, reject) => {
      upload.once('finish', () => resolve());
      upload.once('error', reject);
      upload.end(body);
    });
  }

  async get(key: string): Promise<Buffer> {
    const [file] = await this.bucket().find({ filename: key }).limit(1).toArray();
    if (!file) throw notFound('File');
    const chunks: Buffer[] = [];
    for await (const chunk of this.bucket().openDownloadStream(file._id)) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks);
  }

  async remove(key: string): Promise<void> {
    const bucket = this.bucket();
    for (const file of await bucket.find({ filename: key }).toArray()) await bucket.delete(file._id);
  }

  async signedUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): Promise<string> {
    return signedApiUrl(key, opts);
  }
}

class S3Storage implements StorageDriver {
  private readonly client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials:
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
  private readonly bucket = env.S3_BUCKET ?? 'hireflow-resumes';

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType, ServerSideEncryption: 'AES256' }),
    );
  }

  async get(key: string): Promise<Buffer> {
    const out = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    const bytes = await out.Body?.transformToByteArray();
    return Buffer.from(bytes ?? []);
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async signedUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: opts.contentType,
        ResponseContentDisposition: `attachment; filename="${opts.filename.replace(/"/g, '')}"`,
      }),
      { expiresIn: opts.ttlSeconds },
    );
  }
}

const drivers = { local: () => new LocalStorage(), mongodb: () => new DatabaseStorage(), s3: () => new S3Storage() };
export const storage: StorageDriver = drivers[env.STORAGE_DRIVER]();

/** Verifies a file URL token signed by this API. Returns null when invalid or expired. */
export function verifyLocalFileToken(token: string): { key: string; filename: string; contentType: string } | null {
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return null;
  if (!safeEqual(hmac(env.FILE_URL_SECRET, encoded), sig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as { k: string; f: string; c: string; e: number };
    if (payload.e < Math.floor(Date.now() / 1000)) return null;
    return { key: payload.k, filename: payload.f, contentType: payload.c };
  } catch {
    return null;
  }
}
