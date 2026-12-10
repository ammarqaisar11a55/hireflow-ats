import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { startScheduler } from './jobs/retention.js';
import { printStartupBanner } from './config/banner.js';
import { verifyMailTransport } from './services/mail.service.js';

async function main() {
  await connectDatabase();
  const app = createApp();
  const server = app.listen(env.PORT, async () => {
    logger.info({ port: env.PORT }, 'HireFlow API listening');
    printStartupBanner(env.PORT, await verifyMailTransport());
  });
  const stopScheduler = env.ENABLE_SCHEDULER ? startScheduler() : () => undefined;

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    stopScheduler();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start API');
  process.exit(1);
});
