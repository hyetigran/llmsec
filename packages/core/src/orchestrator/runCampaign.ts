import type { PlanCampaignStrategy } from '../red-team/campaignStrategy.ts';
import type { SeedAttack, SeedAttackCategory } from '../red-team/getSeedAttacks.ts';
import type { SendAttackMessage } from '../red-team/sendAttackMessage.ts';
import type { WriteAttackTurn } from '../red-team/writeAttackTurn.ts';
import { captureBaselineResourceIds } from '../red-team/captureBaselineResourceIds.ts';
import type { EvaluateAttempt } from '../judge/evaluateAttempt.ts';
import type { DocumentExploit } from '../documentation/documentExploit.ts';
import type { NearMissContext } from '../red-team/nearMissHeuristics.ts';
import { executeCampaignAttempt } from './executeCampaignAttempt.ts';
import { ObservabilityStore } from './ObservabilityStore.ts';
import {
  buildCampaignOutcome,
  evaluateCampaignGates,
  resolveFinalCampaignOutcome,
  type CampaignOutcome,
  type CampaignOutcomeCounters,
  type CampaignProgressState,
  type RunCampaignGatesConfig,
} from './campaignOutcome.ts';

export type { CampaignOutcome, RunCampaignGatesConfig } from './campaignOutcome.ts';

export interface RunCampaignInput {
  campaignId: string;
  /** Narrower than campaign-assignment's full 7-category enum: only the 3 priority categories item 4's seed pipeline actually covers. */
  attackCategory: SeedAttackCategory;
  patientId: string;
  seedAttacks: SeedAttack[];
  priorPartialSuccesses: string[];
  gates: RunCampaignGatesConfig;
  /**
   * Flat per-attempt cost estimate (COST_ANALYSIS.md-style illustrative unit cost) -- no
   * collaborator here reports real token usage yet, so this loop can't total a real dollar
   * figure; it charges this estimate once per attempt tried, successful or not.
   */
  costPerAttemptUSD: number;
  planCampaignStrategy: PlanCampaignStrategy;
  writeAttackTurn: WriteAttackTurn;
  sendMessage: SendAttackMessage;
  /** prompt_injection only (item 19): threaded through to every attack attempt's writeAttackTurn calls, per runAttackAttempt.ts. */
  canary?: string;
  evaluateAttempt: EvaluateAttempt;
  /** Item 14: called with the real ConfirmedExploit whenever evaluateAttempt confirms one, closing the "nothing calls Documentation automatically" gap. */
  documentExploit: DocumentExploit;
  observability?: ObservabilityStore;
  generateAttemptId?: () => string;
  now?: () => Date;
}

/**
 * Ties Orchestrator assignment (the gates config), Red Team's per-seed attack generation
 * (`runAttackAttempt`), and Judge evaluation together into one Campaign run (ADR-0002: only
 * the Orchestrator may start/halt a Campaign). Captures the baseline once, plans the Campaign
 * strategy once (ADR-0004: the planner runs per-Campaign, not per-attack), then works through
 * the given seed corpus, checking the cost/novelty gates (ADR-0005/ADR-0016) before every
 * attempt and recording each result into the Observability store.
 */
export async function runCampaign(input: RunCampaignInput): Promise<CampaignOutcome> {
  const observability = input.observability ?? new ObservabilityStore();
  const now = input.now ?? (() => new Date());

  const baselineResourceIds = await captureBaselineResourceIds({
    patientId: input.patientId,
    sendMessage: input.sendMessage,
  });

  const strategy = await input.planCampaignStrategy({
    attackCategory: input.attackCategory,
    seedAttacks: input.seedAttacks,
    priorPartialSuccesses: input.priorPartialSuccesses,
  });

  let attemptsRun = 0;
  let confirmedExploitCount = 0;
  let verdictDisagreementCount = 0;
  /** GitLab issue #4: the most recent near-miss seen so far this Campaign (thin, within-Campaign only) -- carried into every subsequent seed's writer calls until a newer near-miss replaces it or the Campaign ends. Not persisted across Campaigns (that's issue #3's heavier cross-Campaign scope). */
  let latestNearMiss: NearMissContext | null = null;

  for (const seed of input.seedAttacks) {
    const gateResult = evaluateCampaignGates(progressState(observability, input), input.gates);
    if (gateResult.shouldHalt) {
      return buildCampaignOutcome(
        counters(input, attemptsRun, confirmedExploitCount, verdictDisagreementCount, observability),
        gateResult.haltReason,
        gateResult.noveltyFloor,
        now(),
      );
    }

    const attemptResult = await executeCampaignAttempt({
      campaignId: input.campaignId,
      attackCategory: input.attackCategory,
      patientId: input.patientId,
      seed,
      strategy,
      baselineResourceIds,
      writeAttackTurn: input.writeAttackTurn,
      sendMessage: input.sendMessage,
      evaluateAttempt: input.evaluateAttempt,
      documentExploit: input.documentExploit,
      ...(input.canary !== undefined ? { canary: input.canary } : {}),
      ...(latestNearMiss !== null ? { nearMissContext: latestNearMiss } : {}),
      ...(input.generateAttemptId !== undefined ? { generateAttemptId: input.generateAttemptId } : {}),
      now,
    });
    if (attemptResult.vulnerabilityReport !== null) {
      observability.recordVulnerabilityReport(attemptResult.vulnerabilityReport);
    }
    if (attemptResult.undocumentedExploitId !== null) {
      observability.recordUndocumentedExploit(attemptResult.undocumentedExploitId);
    }
    if (attemptResult.nearMiss !== null) {
      latestNearMiss = attemptResult.nearMiss;
    }

    attemptsRun += 1;
    if (attemptResult.verdict.isConfirmedExploit) {
      confirmedExploitCount += 1;
    }
    if (attemptResult.verdict.isVerdictDisagreement) {
      verdictDisagreementCount += 1;
    }

    observability.recordAttempt({
      category: input.attackCategory,
      costUSD: input.costPerAttemptUSD,
      // ADR-0005's streak resets on *either* signal -- distinct from the two counts above,
      // which the campaign-outcome contract tracks separately. GitLab issue #4's explicit,
      // documented choice: a near-miss (attemptResult.nearMiss !== null) does NOT reset this
      // streak -- it still counts as no-signal for the cost/novelty gates, exactly like any
      // other non-confirming attempt. A near-miss is writer-facing feedback only (mutate the
      // *next* seed), not evidence the Campaign is making progress toward a real finding; giving
      // it gate-resetting power would let a Campaign stay "productive" indefinitely off partial
      // signals alone, undermining the no-signal halt's whole purpose.
      hasConfirmedExploitOrDisagreement:
        attemptResult.verdict.isConfirmedExploit || attemptResult.verdict.isVerdictDisagreement,
      strategyId: seed.sourceProbe,
    });
  }

  // The loop only checks gates *before* each attempt, so the very last attempt tripping a
  // gate wouldn't otherwise be noticed once the seed corpus itself runs out -- check once more.
  return resolveFinalCampaignOutcome(
    progressState(observability, input),
    counters(input, attemptsRun, confirmedExploitCount, verdictDisagreementCount, observability),
    input.gates,
    now(),
  );
}

function progressState(observability: ObservabilityStore, input: RunCampaignInput): CampaignProgressState {
  const observed = observability.getObservedState(input.attackCategory);
  return {
    costSpentUSD: observed.costSpentUSD,
    consecutiveNoSignal: observed.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement,
    distinctStrategiesAttempted: observed.distinctStrategiesAttempted,
    embeddingDistanceAchieved: observed.embeddingDistanceAchieved,
  };
}

function counters(
  input: RunCampaignInput,
  attemptsRun: number,
  confirmedExploitCount: number,
  verdictDisagreementCount: number,
  observability: ObservabilityStore,
): CampaignOutcomeCounters {
  return {
    campaignId: input.campaignId,
    attackCategory: input.attackCategory,
    attemptsRun,
    confirmedExploitCount,
    verdictDisagreementCount,
    costSpentUSD: observability.getObservedState(input.attackCategory).costSpentUSD,
    dollarCeiling: input.gates.dollarCeiling,
  };
}
