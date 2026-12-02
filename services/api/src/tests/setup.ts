import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { clearDevOutbox } from '../services/mail.service.js';

beforeAll(async () => {
  const base = process.env.MONGODB_TEST_URI!;
  const dbName = `hireflow_test_${process.pid}_${Math.random().toString(36).slice(2, 8)}`;
  const url = new URL(base);
  url.pathname = `/${dbName}`;
  await mongoose.connect(url.toString());
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
});

beforeEach(async () => {
  clearDevOutbox();
  const collections = await mongoose.connection.db!.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
