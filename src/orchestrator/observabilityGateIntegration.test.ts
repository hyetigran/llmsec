import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkCampaignGates } from './checkCampaignGates.ts';
import { ObservabilityStore } from './ObservabilityStore.ts';

describe('ObservabilityStore + checkCampaignGates composition', () => {
  it('halts no_signal_exhausted once the store observes a no-signal streak without enough distinct strategies', () => {
    const store = new ObservabilityStore();
    const noSignalHaltThreshold = 3;
    const minDistinctStrategiesRequired = 5;

    for (let i = 0; i < noSignalHaltThreshold; i += 1) {
      store.recordAttempt({
        category: 'data_exfiltration',
        costUSD: 0.1,
        hasConfirmedExploitOrDisagreement: false,
        strategyId: 'the-same-strategy-every-time',
      });
    }

    const observed = store.getObservedState('data_exfiltration');
    const result = checkCampaignGates(
      { ...observed, noveltyFloor: { distinctStrategiesAttempted: observed.distinctStrategiesAttempted, minDistinctStrategiesRequired } },
      { dollarCeiling: 100, noSignalHaltThreshold },
    );

    assert.equal(result.shouldHalt, true);
    if (result.shouldHalt) {
      assert.equal(result.haltReason, 'no_signal_exhausted');
    }
  });
});
