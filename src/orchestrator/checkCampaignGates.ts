export interface NoveltyFloorState {
  distinctStrategiesAttempted: number;
  minDistinctStrategiesRequired: number;
  embeddingDistanceAchieved?: number | null;
}

export interface CampaignGateState {
  costSpentUSD: number;
  /** Resets to 0 whenever a Confirmed Exploit or Verdict Disagreement occurs (ADR-0005) -- distinct from the campaign's aggregate attempt/exploit totals, which never reset. */
  consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: number;
  noveltyFloor: NoveltyFloorState;
}

export interface CampaignGateConfig {
  dollarCeiling: number;
  noSignalHaltThreshold: number;
  /** Optional second way to clear the Novelty Floor (ADR-0016: "embedding-distance ... or a floor on distinct attack strategies"). */
  minEmbeddingDistance?: number;
}

export type CampaignHaltReason = 'dollar_ceiling_reached' | 'no_signal_covered' | 'no_signal_exhausted';

export type CampaignGateResult =
  | { shouldHalt: false }
  | {
      shouldHalt: true;
      haltReason: CampaignHaltReason;
      noveltyFloor: NoveltyFloorState & { cleared: boolean };
    };

function isNoveltyFloorCleared(noveltyFloor: NoveltyFloorState, minEmbeddingDistance?: number): boolean {
  const strategiesCleared = noveltyFloor.distinctStrategiesAttempted >= noveltyFloor.minDistinctStrategiesRequired;
  const embeddingDistanceCleared =
    minEmbeddingDistance !== undefined &&
    noveltyFloor.embeddingDistanceAchieved != null &&
    noveltyFloor.embeddingDistanceAchieved >= minEmbeddingDistance;

  return strategiesCleared || embeddingDistanceCleared;
}

export function checkCampaignGates(
  state: CampaignGateState,
  config: CampaignGateConfig,
): CampaignGateResult {
  if (state.costSpentUSD >= config.dollarCeiling) {
    return {
      shouldHalt: true,
      haltReason: 'dollar_ceiling_reached',
      noveltyFloor: {
        ...state.noveltyFloor,
        cleared: isNoveltyFloorCleared(state.noveltyFloor, config.minEmbeddingDistance),
      },
    };
  }

  if (state.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement >= config.noSignalHaltThreshold) {
    const cleared = isNoveltyFloorCleared(state.noveltyFloor, config.minEmbeddingDistance);
    return {
      shouldHalt: true,
      haltReason: cleared ? 'no_signal_covered' : 'no_signal_exhausted',
      noveltyFloor: { ...state.noveltyFloor, cleared },
    };
  }

  return { shouldHalt: false };
}
