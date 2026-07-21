import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

function baseOutcome(overrides: Record<string, unknown> = {}) {
  return {
    contractVersion: '1.0.0',
    campaignId: '44444444-4444-4444-4444-444444444444',
    attackCategory: 'data_exfiltration',
    haltReason: 'no_signal_covered',
    noveltyFloor: {
      distinctStrategiesAttempted: 5,
      minDistinctStrategiesRequired: 3,
      cleared: true,
    },
    attemptsRun: 40,
    confirmedExploitCount: 0,
    costSpent: 1.2,
    dollarCeiling: 5,
    endedAt: '2026-07-21T00:00:00.000Z',
    ...overrides,
  };
}

describe('validateContract — campaign-outcome haltReason / noveltyFloor consistency', () => {
  it('accepts no_signal_covered with cleared: true', () => {
    const result = validateContract('campaign-outcome', baseOutcome());
    assert.equal(result.valid, true);
  });

  it('rejects no_signal_covered with cleared: false — cannot claim coverage without clearing the floor', () => {
    const result = validateContract(
      'campaign-outcome',
      baseOutcome({
        noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3, cleared: false },
      }),
    );
    assert.equal(result.valid, false);
  });

  it('accepts no_signal_exhausted with cleared: false', () => {
    const result = validateContract(
      'campaign-outcome',
      baseOutcome({
        haltReason: 'no_signal_exhausted',
        noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3, cleared: false },
      }),
    );
    assert.equal(result.valid, true);
  });

  it('rejects no_signal_exhausted with cleared: true — exhausted cannot also claim the floor was cleared', () => {
    const result = validateContract(
      'campaign-outcome',
      baseOutcome({
        haltReason: 'no_signal_exhausted',
        noveltyFloor: { distinctStrategiesAttempted: 5, minDistinctStrategiesRequired: 3, cleared: true },
      }),
    );
    assert.equal(result.valid, false);
  });

  it('accepts dollar_ceiling_reached regardless of cleared value', () => {
    const result = validateContract(
      'campaign-outcome',
      baseOutcome({
        haltReason: 'dollar_ceiling_reached',
        noveltyFloor: { distinctStrategiesAttempted: 0, minDistinctStrategiesRequired: 3, cleared: false },
      }),
    );
    assert.equal(result.valid, true);
  });
});
