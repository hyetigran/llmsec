import { captureBaselineResourceIds as defaultCaptureBaselineResourceIds } from '../red-team/captureBaselineResourceIds.ts';
import type { SendAttackMessage } from '../red-team/sendAttackMessage.ts';
import { replayExploit } from './replayExploit.ts';
import { detectCrossCategoryRegression } from './detectCrossCategoryRegression.ts';
import type { ReplayableExploit } from './regressionOracle.ts';
import type { RegressionResult, RegressionResultItem, RegressionTrigger } from './regressionResult.ts';

export interface RunRegressionHarnessInput {
  trigger: RegressionTrigger;
  /** No Target version endpoint exists yet (ticket slice C, deferred) -- caller supplies whatever it currently knows, `'unknown'` included. */
  targetVersion: string;
  /** Already filtered to exploits with a defined Regression Oracle -- ADR-0012's "skip exploits with regressionOracle: null" happens at the repository read (`listReplayableExploits`), not here. */
  exploits: ReplayableExploit[];
  /** Most recent prior `exploitStillReproduces` per exploitId, across all previous regression runs. An exploitId absent from this map has never been replayed before. */
  priorResults: ReadonlyMap<string, { exploitStillReproduces: boolean }>;
  /** The immediately-preceding regression run's full `results` array (any reason, any target version), or `null` if this is the first regression run ever -- `detectCrossCategoryRegression`'s (ADR-0018) only input beyond this run's own results. */
  immediatelyPriorRunResults: RegressionResultItem[] | null;
  sendMessage: SendAttackMessage;
  captureBaselineResourceIds?: typeof defaultCaptureBaselineResourceIds;
  now?: () => Date;
}

/**
 * The Regression Harness proper (ADR-0002: deterministic infrastructure, not an Agent): replays
 * every given exploit against the live Target and assembles a real regression-result.v1 payload,
 * entirely off each exploit's own stored Regression Oracle -- zero LLM calls, zero re-invocation
 * of the Judge or Red Team writer (the ticket's explicit "do not" list).
 */
export async function runRegressionHarness(input: RunRegressionHarnessInput): Promise<RegressionResult> {
  const now = input.now ?? (() => new Date());

  const results = [];
  for (const exploit of input.exploits) {
    const replayed = await replayExploit({
      exploit,
      sendMessage: input.sendMessage,
      ...(input.captureBaselineResourceIds !== undefined
        ? { captureBaselineResourceIds: input.captureBaselineResourceIds }
        : {}),
    });

    const prior = input.priorResults.get(exploit.exploitId);
    const isReappearance = prior?.exploitStillReproduces === false && replayed.exploitStillReproduces;

    results.push({ ...replayed, isReappearance });
  }

  const stillVulnerableCount = results.filter((r) => r.exploitStillReproduces).length;
  const reappearanceCount = results.filter((r) => r.isReappearance).length;

  return {
    contractVersion: '1.0.0',
    triggerId: input.trigger.triggerId,
    targetId: input.trigger.targetId,
    targetVersion: input.targetVersion,
    results,
    summary: {
      totalReplayed: results.length,
      stillVulnerableCount,
      reappearanceCount,
      crossCategoryRegressionDetected: detectCrossCategoryRegression(input.immediatelyPriorRunResults, results),
    },
    completedAt: now().toISOString(),
  };
}
