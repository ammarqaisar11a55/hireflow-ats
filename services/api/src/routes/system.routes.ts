import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router, type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { isProduction, env } from '../config/env.js';
import { databaseState } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { changeBus, isRecipient, type ChangeEvent } from '../services/events.service.js';
import { devOutbox } from '../services/mail.service.js';
import { storage, verifyLocalFileToken } from '../services/storage.service.js';
import { asyncHandler } from '../utils/http.js';

export const systemRoutes = Router();

const startedAt = new Date();

systemRoutes.get('/health', (_req, res) => {
  const db = databaseState();
  res.status(db === 'connected' ? 200 : 503).json({
    status: db === 'connected' ? 'ok' : 'degraded',
    database: db,
    uptimeSeconds: Math.round((Date.now() - startedAt.getTime()) / 1000),
    version: process.env.APP_VERSION ?? '1.0.0',
  });
});
systemRoutes.get('/health/live', (_req, res) => res.json({ status: 'ok' }));

/** Signed, short-lived download for privately stored files (local and mongodb storage drivers). */
systemRoutes.get(
  '/files/:token',
  asyncHandler(async (req: Request, res: Response) => {
    const payload = verifyLocalFileToken(req.params.token);
    if (!payload) {
      res.status(403).json({ error: { code: 'LINK_EXPIRED', message: 'This download link is invalid or has expired. Open the file again from HireFlow.' } });
      return;
    }
    const body = await storage.get(payload.key);
    res.setHeader('Content-Type', payload.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${payload.filename.replace(/"/g, '')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(body);
  }),
);

/**
 * Server-Sent Events change feed. Clients authenticate with their bearer token
 * (fetch-based streaming, so the token never appears in a URL) and receive
 * identifier-only change events, then refetch through the REST API.
 */
systemRoutes.get('/events/stream', authenticate, (req: Request, res: Response) => {
  const auth = req.auth!;
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write(`retry: 5000\nevent: ready\ndata: ${JSON.stringify({ at: new Date().toISOString() })}\n\n`);
  const listener = { userId: String(auth.userId), role: auth.role, organizationId: auth.organizationId ? String(auth.organizationId) : null };
  const onChange = (event: ChangeEvent) => {
    if (!isRecipient(event, listener)) return;
    const { userIds: _u, roles: _r, broadcastCandidates: _b, ...safe } = event;
    res.write(`event: change\ndata: ${JSON.stringify(safe)}\n\n`);
  };
  changeBus.on('change', onChange);
  const heartbeat = setInterval(() => res.write(`: ping\n\n`), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    changeBus.off('change', onChange);
  });
});

// OpenAPI documentation from the shared contract.
function loadOpenApi(): Record<string, unknown> | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    process.env.OPENAPI_PATH,
    path.resolve(here, '../../../../packages/contracts/openapi.yaml'),
    path.resolve(here, '../../openapi.yaml'),
    path.resolve(process.cwd(), 'openapi.yaml'),
    path.resolve(process.cwd(), '../../packages/contracts/openapi.yaml'),
  ].filter(Boolean) as string[];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const doc = YAML.parse(fs.readFileSync(p, 'utf8')) as Record<string, unknown>;
      doc.servers = [{ url: `${env.PUBLIC_API_URL}/api/v1` }];
      return doc;
    }
  }
  return null;
}
const openapi = loadOpenApi();
if (openapi) {
  systemRoutes.get('/openapi.json', (_req, res) => res.json(openapi));
  systemRoutes.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: 'HireFlow ATS API' }));
}

// Development mailbox: lets the demo show verification and reset emails without SMTP.
if (!isProduction && env.ENABLE_DEV_MAILBOX) {
  systemRoutes.get('/dev/mailbox', (_req, res) => res.json({ data: devOutbox() }));
}
