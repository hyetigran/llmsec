import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';

/**
 * The one place a real Postgres connection is opened. Takes a connection string explicitly
 * (never reads process.env itself) -- same "never construct a real collaborator implicitly"
 * discipline packages/core's createAnthropicClientFromEnv/OpenemrTargetAdapter follow, so tests
 * can never accidentally reach a real database just by importing this module.
 */
export function createDb(connectionString: string): NodePgDatabase {
  const pool = new Pool({ connectionString });
  return drizzle(pool);
}
