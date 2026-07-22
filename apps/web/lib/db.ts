import { createDb, DrizzlePostgresRepository, type CampaignRepository } from '@agentforge/db';

/**
 * One repository instance per server process (Next.js dev/prod server, or a single Vercel
 * function invocation) -- never constructed inside a request handler, so a Server Component
 * doesn't open a fresh Postgres pool on every render. Server-only: importing this from a Client
 * Component would try to bundle `pg` into the browser and fail loudly, which is the desired
 * failure mode here, not something to silently guard against.
 */
let repository: CampaignRepository | undefined;

export function getCampaignRepository(): CampaignRepository {
  if (repository === undefined) {
    const db = createDb(requireDatabaseUrl());
    repository = new DrizzlePostgresRepository(db);
  }
  return repository;
}

function requireDatabaseUrl(): string {
  const value = process.env.DATABASE_URL;
  if (value === undefined || value === '') {
    throw new Error(
      'Missing required environment variable: DATABASE_URL. See apps/web/.env.local.example.',
    );
  }
  return value;
}
