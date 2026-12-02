import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
});

/**
 * Executes a callback within a PostgreSQL transaction where the tenant context
 * is injected via `SET LOCAL app.current_tenant`.
 * 
 * Connection Pool Safety:
 * Because `SET LOCAL` is used inside a transaction block, PostgreSQL automatically
 * clears and reverts the setting as soon as the transaction commits or rolls back.
 * This guarantees zero cross-tenant contamination when connections return to the pool.
 */
export async function withTenantContext<T>(
  tenantId: string,
  callback: (tx: PrismaClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number }
): Promise<T> {
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!UUID_REGEX.test(tenantId)) {
    throw new Error(`Security Exception: Invalid tenant ID format "${tenantId}"`);
  }

  const maxAttempts = 2;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          // Inject the verified tenant context into PostgreSQL RLS kernel
          await tx.$executeRawUnsafe(`SET LOCAL app.current_tenant = '${tenantId}'`);
          // Execute business operations within isolated tenant scope
          return await callback(tx as unknown as PrismaClient);
        },
        {
          maxWait: options?.maxWait ?? 10000,
          timeout: options?.timeout ?? 30000,
        }
      );
    } catch (err: any) {
      const msg = String(err?.message || '');
      const isTransientConnectionDrop =
        err?.code === 'P1017' ||
        err?.code === 'P1001' ||
        msg.includes('Closed') ||
        msg.includes('Connection terminated') ||
        msg.includes('ECONNRESET');

      if (attempt < maxAttempts && isTransientConnectionDrop) {
        await prisma.$connect().catch(() => {});
        continue;
      }
      throw err;
    }
  }

  throw new Error('Failed to execute tenant transaction');
}
