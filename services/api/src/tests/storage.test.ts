import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { DatabaseStorage, newStorageKey } from '../services/storage.service.js';

const count = (name: string) => mongoose.connection.db!.collection(name).countDocuments();

describe('files kept in the database', () => {
  it('returns the exact file to another server instance, up to the 5 MB limit', async () => {
    for (const size of [0, 1, 255 * 1024, 5 * 1024 * 1024]) {
      const body = crypto.randomBytes(size);
      const key = newStorageKey('resumes', '.pdf');
      await new DatabaseStorage().put(key, body, 'application/pdf');
      // A different object shares nothing with the first one but the database, like a new Vercel instance.
      const read = await new DatabaseStorage().get(key);
      expect(read.length).toBe(size);
      expect(read.equals(body)).toBe(true);
    }
  });

  it('deletes the file and its data, and reports a missing file as not found', async () => {
    const files = new DatabaseStorage();
    await files.put('resumes/keep.pdf', Buffer.from('keep'), 'application/pdf');
    await files.put('resumes/gone.pdf', crypto.randomBytes(600 * 1024), 'application/pdf');
    await files.remove('resumes/gone.pdf');
    await files.remove('resumes/gone.pdf'); // deleting twice is harmless
    await expect(files.get('resumes/gone.pdf')).rejects.toMatchObject({ status: 404 });
    expect(await count('storage.files')).toBe(1);
    expect(await count('storage.chunks')).toBe(1);
    expect((await files.get('resumes/keep.pdf')).toString()).toBe('keep');
  });

  it('refuses a file that would pass the space limit, and accepts it again once there is room', async () => {
    const files = new DatabaseStorage(1000);
    await files.put('resumes/a.pdf', Buffer.alloc(700), 'application/pdf');
    await expect(files.put('resumes/b.pdf', Buffer.alloc(400), 'application/pdf')).rejects.toMatchObject({ status: 507, code: 'STORAGE_FULL' });
    expect(await count('storage.files')).toBe(1);
    await files.remove('resumes/a.pdf');
    await files.put('resumes/b.pdf', Buffer.alloc(400), 'application/pdf');
  });
});
