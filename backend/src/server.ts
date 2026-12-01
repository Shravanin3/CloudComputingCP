import { app } from './app';
import { ENV } from './config/env';
import { prisma } from './config/database';

async function bootstrap() {
  if (!ENV.DATABASE_URL) {
    console.error(
      '\n[Configuration Error] Missing DATABASE_URL environment variable!\n' +
      'Please create backend/.env with your PostgreSQL connection string, e.g.:\n' +
      'DATABASE_URL="postgresql://<user>:<password>@localhost:5432/msmedb?schema=public"\n'
    );
    process.exit(1);
  }

  // Verify database connectivity with retry for Neon serverless cold start
  let connected = false;
  const maxRetries = 5;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Database] Connecting to PostgreSQL (Attempt ${attempt}/${maxRetries})...`);
      await prisma.$connect();
      console.log('[Database] Connected to PostgreSQL successfully.');
      connected = true;
      break;
    } catch (err: any) {
      console.warn(`[Database] Connection attempt ${attempt} failed: ${err.message || err}`);
      if (attempt < maxRetries) {
        console.log('[Database] Retrying in 3 seconds (Neon compute may be waking up)...');
        await new Promise((res) => setTimeout(res, 3000));
      }
    }
  }

  if (!connected) {
    console.error('[Bootstrap Error] Could not establish database connection after multiple retries.');
    process.exit(1);
  }

  try {
    app.listen(ENV.PORT, () => {
      console.log(`[Server] MSME FinTech Backend listening on port ${ENV.PORT}`);
      console.log(`[Server] Health check: http://localhost:${ENV.PORT}/health`);
      console.log(`[Server] Auth endpoints: http://localhost:${ENV.PORT}/api/v1/auth`);
      console.log(`[Server] Product catalog: http://localhost:${ENV.PORT}/api/v1/products`);
    });
  } catch (err) {
    console.error('[Bootstrap Error] Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();
