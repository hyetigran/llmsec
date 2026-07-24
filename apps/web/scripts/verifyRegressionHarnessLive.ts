/**
 * Manual, one-off verification that the real Regression Harness wiring works end-to-end against
 * the deployed Target and real Postgres -- bypasses the Next.js/Clerk HTTP layer entirely and
 * calls the same `triggerRegressionRun` the API route (`app/api/regression/run/route.ts`) calls,
 * same trick `packages/core/scripts/runLiveCampaign.ts` uses to verify its own pipeline without a
 * deployed environment. Not part of the automated test suite (real network calls, real cost) --
 * run by hand: `pnpm --filter @agentforge/web exec tsx --env-file=../../.env
 * scripts/verifyRegressionHarnessLive.ts`.
 */
import { triggerRegressionRun } from '../lib/regressionHarness.ts';

async function main(): Promise<void> {
  const result = await triggerRegressionRun({
    reason: 'deployment_detected',
    detectedTargetVersion: 'regression-harness-verification-run',
  });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err: unknown) => {
  console.error('Regression Harness live verification failed:', err);
  process.exitCode = 1;
});
