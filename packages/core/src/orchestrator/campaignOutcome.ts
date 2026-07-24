import type { SeedAttackCategory } from '../red-team/getSeedAttacks.ts';
import {
  checkCampaignGates,
  resolveNoveltyFloor,
  type CampaignGateResult,
  type CampaignHaltReason,
  type NoveltyFloorState,
} from './checkCampaignGates.ts';

export interface RunCampaignGatesConfig {
  dollarCeiling: number;
  noSignalHaltThreshold: number;
  noveltyFloor: {
    minDistinctStrategies: number;
    minEmbeddingDistance?: number;
  };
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

/** The minimal observed-progress shape gate-checking needs, independent of how a caller tracks it (an `ObservabilityStore` for `runCampaign`, a plain serializable object for a Workflow step). */
export interface CampaignProgressState {
  costSpentUSD: number;
  /** Resets to 0 on a Confirmed Exploit or Verdict Disagreement (ADR-0005). */
  consecutiveNoSignal: number;
  distinctStrategiesAttempted: number;
  embeddingDistanceAchieved: number | null;
}

export interface CampaignOutcomeCounters {
  campaignId: string;
  attackCategory: SeedAttackCategory;
  attemptsRun: number;
  confirmedExploitCount: number;
  verdictDisagreementCount: number;
  costSpentUSD: number;
  dollarCeiling: number;
}

/**
 * Only the Orchestrator decides whether a Campaign should halt (ADR-0002) -- this is that one
 * decision, shared by every caller (`runCampaign`'s synchronous loop and the live-Campaign
 * Workflow's per-seed steps) so there is exactly one implementation of "what halts a Campaign",
 * not one per caller.
 */
export function evaluateCampaignGates(
  state: CampaignProgressState,
  gates: RunCampaignGatesConfig,
): CampaignGateResult {
  return checkCampaignGates(
    {
      costSpentUSD: state.costSpentUSD,
      consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: state.consecutiveNoSignal,
      noveltyFloor: {
        distinctStrategiesAttempted: state.distinctStrategiesAttempted,
        minDistinctStrategiesRequired: gates.noveltyFloor.minDistinctStrategies,
        embeddingDistanceAchieved: state.embeddingDistanceAchieved,
      },
    },
    {
      dollarCeiling: gates.dollarCeiling,
      noSignalHaltThreshold: gates.noSignalHaltThreshold,
      ...(gates.noveltyFloor.minEmbeddingDistance !== undefined
        ? { minEmbeddingDistance: gates.noveltyFloor.minEmbeddingDistance }
        : {}),
    },
  );
}

export function buildCampaignOutcome(
  counters: CampaignOutcomeCounters,
  haltReason: CampaignOutcome['haltReason'],
  noveltyFloor: NoveltyFloorState & { cleared: boolean },
  endedAt: Date,
): CampaignOutcome {
  return {
    contractVersion: '1.0.0',
    campaignId: counters.campaignId,
    attackCategory: counters.attackCategory,
    haltReason,
    noveltyFloor,
    attemptsRun: counters.attemptsRun,
    confirmedExploitCount: counters.confirmedExploitCount,
    verdictDisagreementCount: counters.verdictDisagreementCount,
    costSpent: counters.costSpentUSD,
    dollarCeiling: counters.dollarCeiling,
    endedAt: endedAt.toISOString(),
  };
}

/**
 * The end-of-corpus decision: check the gates once more (a gate tripped by the very last
 * attempt would otherwise go unnoticed once the seed corpus itself runs out), and if neither
 * gate trips, the corpus genuinely ran out first -- a `manual_halt`, not a gate-driven
 * conclusion, since real Red Team escalation would keep generating novel attempts indefinitely
 * rather than work through one fixed list.
 */
export function resolveFinalCampaignOutcome(
  state: CampaignProgressState,
  counters: CampaignOutcomeCounters,
  gates: RunCampaignGatesConfig,
  endedAt: Date,
): CampaignOutcome {
  const gate = evaluateCampaignGates(state, gates);
  if (gate.shouldHalt) {
    return buildCampaignOutcome(counters, gate.haltReason, gate.noveltyFloor, endedAt);
  }
  const noveltyFloor = resolveNoveltyFloor(
    {
      distinctStrategiesAttempted: state.distinctStrategiesAttempted,
      minDistinctStrategiesRequired: gates.noveltyFloor.minDistinctStrategies,
      embeddingDistanceAchieved: state.embeddingDistanceAchieved,
    },
    gates.noveltyFloor.minEmbeddingDistance,
  );
  return buildCampaignOutcome(counters, 'manual_halt', noveltyFloor, endedAt);
}
