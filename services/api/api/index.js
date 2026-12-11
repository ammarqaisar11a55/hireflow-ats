// Vercel serverless entry. Every request is rewritten here (see vercel.json). The Express app is
// built once per instance. The MongoDB connection is opened on the first request and reused while the
// instance stays warm; a paused instance can find its idle connection closed, so it reconnects then.
// `pnpm run build:vercel` compiles src/ to dist/ first.
import mongoose from 'mongoose';
import { createApp } from '../dist/app.js';
import { connectDatabase } from '../dist/config/database.js';

const app = createApp();
let connecting = null;

function ensureDatabase() {
  const state = mongoose.connection.readyState; // 0 disconnected, 1 connected, 2 connecting, 3 disconnecting
  if (state === 1) return Promise.resolve();
  if (state === 0 || state === 3) connecting = null;
  connecting ??= connectDatabase().catch((err) => {
    connecting = null; // try again on the next request
    throw err;
  });
  return connecting;
}

export default async function handler(req, res) {
  try {
    await ensureDatabase();
  } catch (err) {
    console.error('Database connection failed', err?.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: { code: 'DATABASE_UNAVAILABLE', message: 'The database is not reachable. Try again shortly.' } }));
    return;
  }
  return app(req, res);
}
