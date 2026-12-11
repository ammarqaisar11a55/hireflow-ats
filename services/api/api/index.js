// Vercel serverless entry. Every request is rewritten here (see vercel.json). The Express app is
// built once per instance and the MongoDB connection is opened on the first request and reused by
// later requests that land on the same warm instance. `pnpm build` compiles src/ to dist/ first.
import { createApp } from '../dist/app.js';
import { connectDatabase } from '../dist/config/database.js';

const app = createApp();
let connecting = null;

export default async function handler(req, res) {
  try {
    connecting ??= connectDatabase();
    await connecting;
  } catch (err) {
    connecting = null; // try again on the next request
    console.error('Database connection failed', err?.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: { code: 'DATABASE_UNAVAILABLE', message: 'The database is not reachable. Try again shortly.' } }));
    return;
  }
  return app(req, res);
}
