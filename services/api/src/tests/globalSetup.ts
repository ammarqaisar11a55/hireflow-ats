import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { MongoMemoryServer } from 'mongodb-memory-server';

let server: MongoMemoryServer | null = null;

/**
 * Uses MONGODB_TEST_URI when provided (CI runs a MongoDB service container);
 * otherwise starts an in-memory MongoDB for local runs.
 */
export async function setup() {
  if (!process.env.MONGODB_TEST_URI) {
    server = await MongoMemoryServer.create();
    process.env.MONGODB_TEST_URI = server.getUri();
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hireflow-test-storage-'));
  process.env.STORAGE_LOCAL_DIR = dir;
}

export async function teardown() {
  if (server) await server.stop();
  if (process.env.STORAGE_LOCAL_DIR?.includes('hireflow-test-storage-')) fs.rmSync(process.env.STORAGE_LOCAL_DIR, { recursive: true, force: true });
}
