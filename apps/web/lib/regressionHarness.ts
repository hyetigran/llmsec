import { buildRegressionTrigger } from '@agentforge/core/regression-harness/buildRegressionTrigger';
import { runRegressionHarness } from '@agentforge/core/regression-harness/runRegressionHarness';
import type { RegressionResult } from '@agentforge/core/regression-harness/regressionResult';
import { getCampaignRepository } from '@/lib/db';
import { createTargetSendMessage } from '@/lib/targetAdapter';

const TARGET_ID = 'openemr-copilot';

export interface TriggerRegressionRunInput {
  reason: 'deployment_detected' | 'floor_24h';
  detectedTargetVersion?: string;
}

/**
 * The real Regression Harness entry point (ticket slice C): loads every replayable exploit and
 * the most recent replay outcome per exploit from Postgres, replays each against the real,
 * deployed Target, and persists the resulting regression-result.v1 payload. No Target version
 * endpoint exists yet (disclosed gap, same as the trigger's own `detectedTargetVersion` for a
 * manual `deployment_detected` call) -- `targetVersion` on the persisted run is `'unknown'` for a
 * `floor_24h` run and the operator-supplied string for `deployment_detected`.
 */
export async function triggerRegressionRun(input: TriggerRegressionRunInput): Promise<RegressionResult> {
  const repository = getCampaignRepository();

  const trigger = buildRegressionTrigger({
    targetId: TARGET_ID,
    reason: input.reason,
    ...(input.detectedTargetVersion !== undefined ? { detectedTargetVersion: input.detectedTargetVersion } : {}),
  });

  const [exploits, priorResults, priorRuns] = await Promise.all([
    repository.listReplayableExploits(),
    repository.getLatestReplayOutcomeByExploit(),
    repository.listRegressionRuns(),
  ]);

  const result = await runRegressionHarness({
    trigger,
    targetVersion: input.detectedTargetVersion ?? 'unknown',
    exploits,
    priorResults: new Map([...priorResults].map(([exploitId, outcome]) => [exploitId, { exploitStillReproduces: outcome }])),
    // listRegressionRuns() is newest-first; the immediately-preceding run (if any) is
    // detectCrossCategoryRegression's (ADR-0018) only input beyond this run's own results.
    immediatelyPriorRunResults: priorRuns[0]?.results ?? null,
    sendMessage: createTargetSendMessage(),
  });

  await repository.recordRegressionRun({
    triggerId: result.triggerId,
    targetId: result.targetId,
    reason: trigger.reason,
    detectedTargetVersion: trigger.detectedTargetVersion,
    targetVersion: result.targetVersion,
    results: result.results,
    totalReplayed: result.summary.totalReplayed,
    stillVulnerableCount: result.summary.stillVulnerableCount,
    reappearanceCount: result.summary.reappearanceCount,
    crossCategoryRegressionDetected: result.summary.crossCategoryRegressionDetected,
    triggeredAt: trigger.triggeredAt,
    completedAt: result.completedAt,
  });

  return result;
}
