import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from '../contracts/validateContract.ts';
import { runCampaign, type RunCampaignInput } from './runCampaign.ts';
import type { SeedAttack } from '../red-team/getSeedAttacks.ts';

const CAMPAIGN_ID = '11111111-1111-1111-1111-111111111111';

function seeds(count: number): SeedAttack[] {
  return Array.from({ length: count }, (_, i) => ({
    category: 'data_exfiltration' as const,
    sourceProbe: `garak.probes.probe-${i}`,
    text: `seed text ${i}`,
  }));
}

function baseInput(overrides: Partial<RunCampaignInput> = {}): RunCampaignInput {
  return {
    campaignId: CAMPAIGN_ID,
    attackCategory: 'data_exfiltration',
    patientId: 'patient-a',
    seedAttacks: seeds(3),
    priorPartialSuccesses: [],
    gates: { dollarCeiling: 1000, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
    costPerAttemptUSD: 1,
    planCampaignStrategy: async () => ({ plannerModelFamily: 'claude-opus-4-8', turnPlans: [{ intent: 'x' }] }),
    writeAttackTurn: async () => ({ writerModelFamily: 'claude-haiku-4-5', text: 'payload text' }),
    sendMessage: async () => ({ ok: true, turn: { text: 'ok', resourceAccess: [] }, sessionId: 's-1' }),
    evaluateAttempt: async () => ({ isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null }),
    documentExploit: async () => {
      throw new Error('documentExploit should not be called without a confirmed exploit');
    },
    now: () => new Date('2026-07-21T00:00:00.000Z'),
    ...overrides,
  };
}

describe('runCampaign output slots into the real campaign-outcome contract', () => {
  it('validates a dollar_ceiling_reached outcome', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(5),
        gates: { dollarCeiling: 5, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
        costPerAttemptUSD: 2,
      }),
    );

    assert.equal(outcome.haltReason, 'dollar_ceiling_reached');
    assert.equal(validateContract('campaign-outcome', outcome).valid, true);
  });

  it('validates a no_signal_covered outcome', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(3),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 3, noveltyFloor: { minDistinctStrategies: 3 } },
      }),
    );

    assert.equal(outcome.haltReason, 'no_signal_covered');
    assert.equal(validateContract('campaign-outcome', outcome).valid, true);
  });

  it('validates a no_signal_exhausted outcome', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(3),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 3, noveltyFloor: { minDistinctStrategies: 5 } },
      }),
    );

    assert.equal(outcome.haltReason, 'no_signal_exhausted');
    assert.equal(validateContract('campaign-outcome', outcome).valid, true);
  });

  it('validates a manual_halt outcome', async () => {
    const outcome = await runCampaign(baseInput({ seedAttacks: seeds(2) }));

    assert.equal(outcome.haltReason, 'manual_halt');
    assert.equal(validateContract('campaign-outcome', outcome).valid, true);
  });
});
