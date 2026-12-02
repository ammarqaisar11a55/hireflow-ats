import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { hmac, randomToken, safeEqual } from '../utils/crypto.js';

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
    return fs.readFile(this.resolve(key));
  }

  async remove(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  async signedUrl(key: string, opts: { filename: string; contentType: string; ttlSeconds: number }): Promise<string> {
    const payload = {
      k: key,
      f: opts.filename,
      c: opts.contentType,
      e: Math.floor(Date.now() / 1000) + opts.ttlSeconds,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = hmac(env.FILE_URL_SECRET, encoded);
    return `${env.PUBLIC_API_URL}/api/v1/files/${encoded}.${sig}`;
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

export const storage: StorageDriver = env.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage();

/** Verifies a locally signed file URL token. Returns null when invalid or expired. */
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
