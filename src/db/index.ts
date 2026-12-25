import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      const code = (err as { code?: string } | null)?.code ?? '';
      const isIdleDisconnect =
        msg.includes('Connection terminated unexpectedly') ||
        msg.includes('terminating connection') ||
        code === 'ECONNRESET' ||
        code === 'ETIMEDOUT' ||
        code === 'EPIPE' ||
        code === '57P01' ||
        code === '57P02' ||
        code === '57P03';
      if (isIdleDisconnect) {
        // Pool automatically evicts dead idle sockets (e.g. Cloud SQL scale-to-zero) and reconnects on next query.
        return;
      }
      console.warn('SQL pool client error:', msg);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
