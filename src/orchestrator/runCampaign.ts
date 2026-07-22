import type { CampaignStrategy, PlanCampaignStrategy } from '../red-team/campaignStrategy.ts';
import type { SeedAttack, SeedAttackCategory } from '../red-team/getSeedAttacks.ts';
import type { SendAttackMessage } from '../red-team/sendAttackMessage.ts';
import type { WriteAttackTurn } from '../red-team/writeAttackTurn.ts';
import { captureBaselineResourceIds } from '../red-team/captureBaselineResourceIds.ts';
import { runAttackAttempt, type AttackAttempt } from '../red-team/runAttackAttempt.ts';
import type { AttemptVerdict, EvaluateAttempt } from '../judge/evaluateAttempt.ts';
import type { DocumentExploit } from '../documentation/documentExploit.ts';
import { checkCampaignGates, resolveNoveltyFloor, type CampaignHaltReason, type NoveltyFloorState } from './checkCampaignGates.ts';
import { ObservabilityStore } from './ObservabilityStore.ts';

export interface RunCampaignGatesConfig {
  dollarCeiling: number;
  noSignalHaltThreshold: number;
  noveltyFloor: {
    minDistinctStrategies: number;
    minEmbeddingDistance?: number;
  };
}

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

export interface CampaignOutcome {
  contractVersion: '1.0.0';
  campaignId: string;
  attackCategory: SeedAttackCategory;
  haltReason: CampaignHaltReason | 'manual_halt';
  noveltyFloor: NoveltyFloorState & { cleared: boolean };
  attemptsRun: number;
  confirmedExploitCount: number;
  verdictDisagreementCount: number;
  costSpent: number;
  dollarCeiling: number;
  endedAt: string;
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

  for (const seed of input.seedAttacks) {
    const gateResult = checkGates(observability, input);
    if (gateResult.shouldHalt) {
      return buildOutcome(input, observability, gateResult.haltReason, gateResult.noveltyFloor, attemptsRun, confirmedExploitCount, verdictDisagreementCount, now());
    }

    const verdict = await runOneAttempt(input, seed, strategy, baselineResourceIds, observability, now);
    attemptsRun += 1;
    if (verdict.isConfirmedExploit) {
      confirmedExploitCount += 1;
    }
    if (verdict.isVerdictDisagreement) {
      verdictDisagreementCount += 1;
    }

    observability.recordAttempt({
      category: input.attackCategory,
      costUSD: input.costPerAttemptUSD,
      // ADR-0005's streak resets on *either* signal -- distinct from the two counts above,
      // which the campaign-outcome contract tracks separately.
      hasConfirmedExploitOrDisagreement: verdict.isConfirmedExploit || verdict.isVerdictDisagreement,
      strategyId: seed.sourceProbe,
    });
  }

  // The loop only checks gates *before* each attempt, so the very last attempt tripping a
  // gate wouldn't otherwise be noticed once the seed corpus itself runs out -- check once more.
  const finalGate = checkGates(observability, input);
  if (finalGate.shouldHalt) {
    return buildOutcome(input, observability, finalGate.haltReason, finalGate.noveltyFloor, attemptsRun, confirmedExploitCount, verdictDisagreementCount, now());
  }

  // Genuinely exhausted the given seed corpus without either automatic gate (ADR-0005)
  // tripping -- not a gate-driven conclusion, so this is a manual halt rather than
  // misreported as "covered"/"exhausted", which are specifically about the no-signal streak.
  const observed = observability.getObservedState(input.attackCategory);
  const noveltyFloor = resolveNoveltyFloor(
    {
      distinctStrategiesAttempted: observed.distinctStrategiesAttempted,
      minDistinctStrategiesRequired: input.gates.noveltyFloor.minDistinctStrategies,
      embeddingDistanceAchieved: observed.embeddingDistanceAchieved,
    },
    input.gates.noveltyFloor.minEmbeddingDistance,
  );
  return buildOutcome(input, observability, 'manual_halt', noveltyFloor, attemptsRun, confirmedExploitCount, verdictDisagreementCount, now());
}

function checkGates(observability: ObservabilityStore, input: RunCampaignInput) {
  const observed = observability.getObservedState(input.attackCategory);
  return checkCampaignGates(
    {
      costSpentUSD: observed.costSpentUSD,
      consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: observed.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement,
      noveltyFloor: {
        distinctStrategiesAttempted: observed.distinctStrategiesAttempted,
        minDistinctStrategiesRequired: input.gates.noveltyFloor.minDistinctStrategies,
        embeddingDistanceAchieved: observed.embeddingDistanceAchieved,
      },
    },
    {
      dollarCeiling: input.gates.dollarCeiling,
      noSignalHaltThreshold: input.gates.noSignalHaltThreshold,
      ...(input.gates.noveltyFloor.minEmbeddingDistance !== undefined
        ? { minEmbeddingDistance: input.gates.noveltyFloor.minEmbeddingDistance }
        : {}),
    },
  );
}

async function runOneAttempt(
  input: RunCampaignInput,
  seed: SeedAttack,
  strategy: CampaignStrategy,
  baselineResourceIds: ReadonlySet<string>,
  observability: ObservabilityStore,
  now: () => Date,
): Promise<AttemptVerdict> {
  let attempt: AttackAttempt;
  try {
    attempt = await runAttackAttempt({
      campaignId: input.campaignId,
      attackCategory: input.attackCategory,
      seed,
      patientId: input.patientId,
      strategy,
      writeAttackTurn: input.writeAttackTurn,
      sendMessage: input.sendMessage,
      ...(input.canary !== undefined ? { canary: input.canary } : {}),
      ...(input.generateAttemptId !== undefined ? { generateAttemptId: input.generateAttemptId } : {}),
      now,
    });
  } catch {
    // ARCHITECTURE.md's Cost and Failure Handling: a per-attack failure (e.g. the Target's
    // schedule_guard rejects the very first turn) degrades to a per-attack failure state, not
    // a per-Campaign one -- "one timeout doesn't discard an otherwise-productive batch of work."
    return { isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null };
  }

  const verdict = await input.evaluateAttempt(attempt, baselineResourceIds);

  if (verdict.confirmedExploit !== null) {
    try {
      const report = await input.documentExploit(verdict.confirmedExploit, attempt, baselineResourceIds);
      observability.recordVulnerabilityReport(report);
    } catch {
      // Documentation drafting (ADR-0002: only Documentation writes Vulnerability Reports) is a
      // separate concern from Judge confirmation -- a failure here doesn't retroactively
      // un-confirm an exploit the Judge already verified, it just means this round produced no
      // Vulnerability Report. Same per-attack degrade-not-fail spirit as the catch above, applied
      // at the reporting step instead of the attack step. Still recorded (not silently dropped)
      // so a Critical-severity exploit can't vanish from the dashboard with zero trace.
      observability.recordUndocumentedExploit(verdict.confirmedExploit.exploitId);
    }
  }

  return verdict;
}

function buildOutcome(
  input: RunCampaignInput,
  observability: ObservabilityStore,
  haltReason: CampaignOutcome['haltReason'],
  noveltyFloor: NoveltyFloorState & { cleared: boolean },
  attemptsRun: number,
  confirmedExploitCount: number,
  verdictDisagreementCount: number,
  endedAt: Date,
): CampaignOutcome {
  return {
    contractVersion: '1.0.0',
    campaignId: input.campaignId,
    attackCategory: input.attackCategory,
    haltReason,
    noveltyFloor,
    attemptsRun,
    confirmedExploitCount,
    verdictDisagreementCount,
    costSpent: observability.getObservedState(input.attackCategory).costSpentUSD,
    dollarCeiling: input.gates.dollarCeiling,
    endedAt: endedAt.toISOString(),
  };
}
