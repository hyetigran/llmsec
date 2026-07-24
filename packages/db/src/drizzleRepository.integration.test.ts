import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { createDb } from './createDb.ts';
import { DrizzlePostgresRepository } from './drizzleRepository.ts';
import { requireEnv } from './requireEnv.ts';
import { campaignRuns, campaigns, confirmedExploits, regressionRuns, vulnerabilityReports } from './schema.ts';
import { runCampaignRepositoryContractTests } from './repositoryContractTests.ts';

/**
 * Real Postgres, not a stub: `pnpm --filter @agentforge/db test:integration` requires
 * `DATABASE_URL` pointing at a reachable, migrated Postgres (see docker-compose.yml at the repo
 * root -- `docker compose up -d db && pnpm --filter @agentforge/db db:migrate` first). Kept out
 * of the default `pnpm test` (fakeRepository.test.ts covers the same contract hermetically),
 * matching this repo's existing "zero real network calls in the default suite" discipline.
 */
const db: NodePgDatabase = createDb(requireEnv('DATABASE_URL'));

async function freshRepository(): Promise<DrizzlePostgresRepository> {
  // Children before parent -- vulnerabilityReports, campaignRuns, and confirmedExploits all have
  // an FK on campaigns; regressionRuns has no FK, order doesn't matter for it.
  await db.delete(campaignRuns);
  await db.delete(vulnerabilityReports);
  await db.delete(confirmedExploits);
  await db.delete(regressionRuns);
  await db.delete(campaigns);
  return new DrizzlePostgresRepository(db);
}

runCampaignRepositoryContractTests('DrizzlePostgresRepository (real Postgres)', freshRepository);
