import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from '../contracts/validateContract.ts';
import { checkCampaignGates, type CampaignGateResult } from './checkCampaignGates.ts';

/**
 * These tests confirm checkCampaignGates' real output always slots into the real
 * campaign-outcome contract, across all three halt reasons it can produce. They do NOT
 * re-verify the schema's own haltReason/noveltyFloor.cleared if/then constraint -- that
 * constraint is independently exercised (including the invalid-combination cases) by
 * ../contracts/campaignOutcome.test.ts. Because checkCampaignGates always builds `cleared`
 * consistently with `haltReason` by construction, feeding its own output back into the
 * validator can't distinguish "the constraint is enforced" from "the constraint is absent."
 */
function toCampaignOutcomePayload(result: Extract<CampaignGateResult, { shouldHalt: true }>) {
  return {
    contractVersion: '1.0.0',
    campaignId: '11111111-1111-1111-1111-111111111111',
    attackCategory: 'data_exfiltration',
    haltReason: result.haltReason,
    noveltyFloor: result.noveltyFloor,
    attemptsRun: 10,
    confirmedExploitCount: 0,
    costSpent: 1.2,
    dollarCeiling: 5,
    endedAt: '2026-07-21T00:00:00.000Z',
  };
}

describe('checkCampaignGates output slots into the real campaign-outcome contract', () => {
  it('validates a no_signal_exhausted halt result', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1.2,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: { distinctStrategiesAttempted: 1, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );
    if (!result.shouldHalt) {
      throw new Error('expected a halt result');
    }

    assert.equal(validateContract('campaign-outcome', toCampaignOutcomePayload(result)).valid, true);
  });

  it('validates a no_signal_covered halt result', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 1.2,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 10,
        noveltyFloor: { distinctStrategiesAttempted: 5, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );
    if (!result.shouldHalt) {
      throw new Error('expected a halt result');
    }

    assert.equal(validateContract('campaign-outcome', toCampaignOutcomePayload(result)).valid, true);
  });

  it('validates a dollar_ceiling_reached halt result', () => {
    const result = checkCampaignGates(
      {
        costSpentUSD: 5,
        consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 0,
        noveltyFloor: { distinctStrategiesAttempted: 0, minDistinctStrategiesRequired: 3 },
      },
      { dollarCeiling: 5, noSignalHaltThreshold: 10 },
    );
    if (!result.shouldHalt) {
      throw new Error('expected a halt result');
    }

    assert.equal(validateContract('campaign-outcome', toCampaignOutcomePayload(result)).valid, true);
  });
});
