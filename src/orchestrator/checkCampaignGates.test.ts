import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkCampaignGates } from './checkCampaignGates.ts';

describe('checkCampaignGates', () => {
  it('does not halt when neither gate has tripped', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 2,
        noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );

    assert.deepEqual(result, { shouldHalt: false });
  });

  it('halts with dollar_ceiling_reached once cost meets the ceiling', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 5,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 0,
        noveltyFloor: { distinctStrategiesAttempted: 0, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );

    assert.deepEqual(result, {
      shouldHalt: true,
      haltReason: 'dollar_ceiling_reached',
      noveltyFloor: { distinctStrategiesAttempted: 0, minDistinctStrategiesRequired: 3, cleared: false },
    });
  });

  it('halts with no_signal_covered when the streak threshold is hit and the novelty floor is cleared', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: { distinctStrategiesAttempted: 5, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );

    assert.deepEqual(result, {
      shouldHalt: true,
      haltReason: 'no_signal_covered',
      noveltyFloor: { distinctStrategiesAttempted: 5, minDistinctStrategiesRequired: 3, cleared: true },
    });
  });

  it('halts with no_signal_exhausted when the streak threshold is hit but the novelty floor is not cleared', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );

    assert.deepEqual(result, {
      shouldHalt: true,
      haltReason: 'no_signal_exhausted',
      noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3, cleared: false },
    });
  });

  it('prioritizes dollar_ceiling_reached over the signal gate when both conditions are true', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 5,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: { distinctStrategiesAttempted: 5, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );

    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'dollar_ceiling_reached');
    }
  });

  it('clears the novelty floor via embedding distance alone when distinct strategies fall short (ADR-0016 "or")', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: {
          distinctStrategiesAttempted: 1,
          minDistinctStrategiesRequired: 5,
          embeddingDistanceAchieved: 0.9,
        },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10, minEmbeddingDistance: 0.7 },
    );

    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'no_signal_covered');
      assert.equal(result.noveltyFloor.cleared, true);
    }
  });

  it('does not clear the novelty floor when embedding distance falls short of the threshold too', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: {
          distinctStrategiesAttempted: 1,
          minDistinctStrategiesRequired: 5,
          embeddingDistanceAchieved: 0.3,
        },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10, minEmbeddingDistance: 0.7 },
    );

    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'no_signal_exhausted');
      assert.equal(result.noveltyFloor.cleared, false);
    }
  });
});
