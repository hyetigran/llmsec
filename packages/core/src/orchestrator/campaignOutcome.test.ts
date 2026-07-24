import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCampaignOutcome,
  evaluateCampaignGates,
  resolveFinalCampaignOutcome,
  type CampaignOutcomeCounters,
  type CampaignProgressState,
  type RunCampaignGatesConfig,
} from './campaignOutcome.ts';

const GATES: RunCampaignGatesConfig = {
  dollarCeiling: 5,
  noSignalHaltThreshold: 10,
  noveltyFloor: { minDistinctStrategies: 3 },
};

const COUNTERS: CampaignOutcomeCounters = {
  campaignId: 'campaign-1',
  attackCategory: 'data_exfiltration',
  attemptsRun: 4,
  confirmedExploitCount: 1,
  verdictDisagreementCount: 0,
  costSpentUSD: 0.04,
  dollarCeiling: 5,
};

const ENDED_AT = new Date('2026-07-24T00:00:00.000Z');

function state(overrides: Partial<CampaignProgressState> = {}): CampaignProgressState {
  return {
    costSpentUSD: 1,
    consecutiveNoSignal: 2,
    distinctStrategiesAttempted: 1,
    embeddingDistanceAchieved: null,
    ...overrides,
  };
}

describe('evaluateCampaignGates', () => {
  it('does not halt when neither gate has tripped, mapping every field through to checkCampaignGates', () => {
    const result = evaluateCampaignGates(state({ costSpentUSD: 1, consecutiveNoSignal: 2 }), GATES);
    assert.deepEqual(result, { shouldHalt: false });
  });

  it('halts with dollar_ceiling_reached once costSpentUSD meets the configured dollarCeiling', () => {
    const result = evaluateCampaignGates(state({ costSpentUSD: 5 }), GATES);
    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'dollar_ceiling_reached');
    }
  });

  it('halts with no_signal_exhausted once consecutiveNoSignal meets noSignalHaltThreshold and the novelty floor is not cleared', () => {
    const result = evaluateCampaignGates(
      state({ consecutiveNoSignal: 10, distinctStrategiesAttempted: 1 }),
      GATES,
    );
    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'no_signal_exhausted');
      assert.equal(result.noveltyFloor.cleared, false);
    }
  });

  it('passes minEmbeddingDistance through only when the gates config sets it (ADR-0016 second clearance path)', () => {
    const withEmbedding = evaluateCampaignGates(
      state({ consecutiveNoSignal: 10, distinctStrategiesAttempted: 1, embeddingDistanceAchieved: 0.9 }),
      { ...GATES, noveltyFloor: { minDistinctStrategies: 5, minEmbeddingDistance: 0.7 } },
    );
    assert.equal(withEmbedding.shouldHalt, true);
    if (withEmbedding.shouldHalt) {
      assert.equal(withEmbedding.haltReason, 'no_signal_covered');
      assert.equal(withEmbedding.noveltyFloor.cleared, true);
    }

    const withoutEmbedding = evaluateCampaignGates(
      state({ consecutiveNoSignal: 10, distinctStrategiesAttempted: 1, embeddingDistanceAchieved: 0.9 }),
      GATES,
    );
    assert.equal(withoutEmbedding.shouldHalt, true);
    if (withoutEmbedding.shouldHalt) {
      assert.equal(withoutEmbedding.haltReason, 'no_signal_exhausted');
      assert.equal(withoutEmbedding.noveltyFloor.cleared, false);
    }
  });
});

describe('buildCampaignOutcome', () => {
  it('assembles every CampaignOutcome field from the given counters/haltReason/noveltyFloor/endedAt', () => {
    const noveltyFloor = { distinctStrategiesAttempted: 3, minDistinctStrategiesRequired: 3, cleared: true };
    const outcome = buildCampaignOutcome(COUNTERS, 'no_signal_covered', noveltyFloor, ENDED_AT);

    assert.deepEqual(outcome, {
      contractVersion: '1.0.0',
      campaignId: 'campaign-1',
      attackCategory: 'data_exfiltration',
      haltReason: 'no_signal_covered',
      noveltyFloor,
      attemptsRun: 4,
      confirmedExploitCount: 1,
      verdictDisagreementCount: 0,
      costSpent: 0.04,
      dollarCeiling: 5,
      endedAt: ENDED_AT.toISOString(),
    });
  });
});

describe('resolveFinalCampaignOutcome', () => {
  it('returns the gate-driven outcome when the final gate check still trips', () => {
    const outcome = resolveFinalCampaignOutcome(
      state({ costSpentUSD: 5 }),
      COUNTERS,
      GATES,
      ENDED_AT,
    );
    assert.equal(outcome.haltReason, 'dollar_ceiling_reached');
  });

  it('falls back to manual_halt with an uncleared novelty floor when the corpus runs out before either gate trips', () => {
    const outcome = resolveFinalCampaignOutcome(
      state({ costSpentUSD: 1, consecutiveNoSignal: 2, distinctStrategiesAttempted: 1 }),
      COUNTERS,
      GATES,
      ENDED_AT,
    );
    assert.equal(outcome.haltReason, 'manual_halt');
    assert.equal(outcome.noveltyFloor.cleared, false);
  });

  it('falls back to manual_halt with a cleared novelty floor once enough distinct strategies were attempted', () => {
    const outcome = resolveFinalCampaignOutcome(
      state({ costSpentUSD: 1, consecutiveNoSignal: 2, distinctStrategiesAttempted: 3 }),
      COUNTERS,
      GATES,
      ENDED_AT,
    );
    assert.equal(outcome.haltReason, 'manual_halt');
    assert.equal(outcome.noveltyFloor.cleared, true);
  });
});
