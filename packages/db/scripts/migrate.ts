import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { requireEnv } from '../src/requireEnv.ts';
import { createDb } from '../src/createDb.ts';

async function main(): Promise<void> {
  const db = createDb(requireEnv('DATABASE_URL'));
  const migrationsFolder = fileURLToPath(new URL('../migrations', import.meta.url));
  await migrate(db, { migrationsFolder });
  console.log('Migrations applied.');
}

main().catch((err: unknown) => {
  console.error('Migration failed:', err);
  process.exitCode = 1;
});
