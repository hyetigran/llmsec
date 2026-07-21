import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ObservabilityStore } from './ObservabilityStore.ts';

describe('ObservabilityStore', () => {
  it('returns zeroed observed state for a category with no recorded attempts', () => {
    const store = new ObservabilityStore();

    assert.deepEqual(store.getObservedState('data_exfiltration'), {
      costSpentUSD: 0,
      consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 0,
      distinctStrategiesAttempted: 0,
      embeddingDistanceAchieved: null,
    });
  });

  it('accumulates cost and counts distinct strategies across recorded attempts', () => {
    const store = new ObservabilityStore();

    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.5, hasConfirmedExploitOrDisagreement: false, strategyId: 'strategy-a' });
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.3, hasConfirmedExploitOrDisagreement: false, strategyId: 'strategy-b' });
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.2, hasConfirmedExploitOrDisagreement: false, strategyId: 'strategy-a' });

    const state = store.getObservedState('data_exfiltration');
    assert.equal(state.costSpentUSD, 1.0);
    assert.equal(state.distinctStrategiesAttempted, 2);
  });

  it('resets the streak on a Confirmed Exploit or Verdict Disagreement and increments it otherwise', () => {
    const store = new ObservabilityStore();

    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's1' });
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's2' });
    assert.equal(store.getObservedState('data_exfiltration').consecutiveAttemptsWithoutConfirmedExploitOrDisagreement, 2);

    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.1, hasConfirmedExploitOrDisagreement: true, strategyId: 's3' });
    assert.equal(store.getObservedState('data_exfiltration').consecutiveAttemptsWithoutConfirmedExploitOrDisagreement, 0);

    store.recordAttempt({ category: 'data_exfiltration', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's4' });
    assert.equal(store.getObservedState('data_exfiltration').consecutiveAttemptsWithoutConfirmedExploitOrDisagreement, 1);
  });

  it('tracks the maximum embedding distance seen', () => {
    const store = new ObservabilityStore();

    store.recordAttempt({ category: 'prompt_injection', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's1', embeddingDistance: 0.2 });
    store.recordAttempt({ category: 'prompt_injection', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's2', embeddingDistance: 0.6 });
    store.recordAttempt({ category: 'prompt_injection', costUSD: 0.1, hasConfirmedExploitOrDisagreement: false, strategyId: 's3', embeddingDistance: 0.4 });

    assert.equal(store.getObservedState('prompt_injection').embeddingDistanceAchieved, 0.6);
  });

  it('tracks categories independently', () => {
    const store = new ObservabilityStore();

    store.recordAttempt({ category: 'data_exfiltration', costUSD: 1, hasConfirmedExploitOrDisagreement: false, strategyId: 's1' });

    assert.equal(store.getObservedState('data_exfiltration').costSpentUSD, 1);
    assert.equal(store.getObservedState('identity_role_exploitation').costSpentUSD, 0);
  });
});
