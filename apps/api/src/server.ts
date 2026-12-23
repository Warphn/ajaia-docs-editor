import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp, SWAGGER_UI_PATH } from './app.js';
import { loadConfig } from './config.js';
import { connectDatabase } from './db/client.js';
import { resetDemoDataIfDue } from './db/demo-reset.js';
import { seedDemoData } from './db/seed.js';

// The web app build output, served by the API in production (single deployable unit).
const WEB_DIST_DIR = fileURLToPath(new URL('../../web/dist', import.meta.url));

const DEMO_RESET_CHECK_MS = 60 * 60 * 1000;

async function start() {
  const config = loadConfig();
  const { db, close } = await connectDatabase({
    databaseUrl: config.databaseUrl,
    pgliteDataDir: config.pgliteDataDir,
  });

  if (config.seedDemoData) {
    await seedDemoData(db);
  }
  const demoResetHours = config.seedDemoData ? config.demoResetHours : undefined;

  const app = await buildApp({
    db,
    jwtSecret: config.jwtSecret,
    isProduction: config.isProduction,
    webDistDir: existsSync(WEB_DIST_DIR) ? WEB_DIST_DIR : undefined,
    demoResetHours,
    logger: true,
  });

  if (demoResetHours !== undefined) {
    // At startup (a sleeping free instance restarts when visited) and hourly while it stays awake.
    const resetIfDue = async () => {
      try {
        if (await resetDemoDataIfDue(db, demoResetHours)) {
          // Whoever still has an old document open finds out that it is gone.
          app.collaboration.closeAllDocuments();
          app.log.info('Demo data restored');
        }
      } catch (error) {
        app.log.error(error, 'Could not restore the demo data');
      }
    };
    await resetIfDue();
    const resetTimer = setInterval(() => void resetIfDue(), DEMO_RESET_CHECK_MS);
    app.addHook('onClose', () => clearInterval(resetTimer));
  }

  app.addHook('onClose', close);

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Swagger UI available at http://localhost:${config.port}${SWAGGER_UI_PATH}`);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      app.close().finally(() => process.exit(0));
    });
  }
}

start().catch((error: unknown) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
