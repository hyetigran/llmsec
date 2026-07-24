import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  scoreCategory,
  rankCategories,
  deriveObservedSignals,
  deriveRegressionSignals,
  type CategorySignals,
  type ScoringWeights,
} from './scoreCategory.ts';
import { ObservabilityStore } from './ObservabilityStore.ts';
import type { RegressionResultItem } from '../regression-harness/regressionResult.ts';

const weights: ScoringWeights = { w1: 1, w2: 1, w3: 1, w4: 1 };

function signals(overrides: Partial<CategorySignals> = {}): CategorySignals {
  return {
    openHighSeverityFindings: 0,
    untestedOrStaleCoverage: 0,
    costSpentInCategoryUSD: 0,
    diminishingReturnsSignal: 0,
    ...overrides,
  };
}

describe('scoreCategory', () => {
  it('computes ARCHITECTURE.md\'s formula: w1*findings + w2*coverage - w3*cost - w4*diminishingReturns', () => {
    const score = scoreCategory(
      signals({ openHighSeverityFindings: 3, untestedOrStaleCoverage: 2, costSpentInCategoryUSD: 4, diminishingReturnsSignal: 1 }),
      { w1: 10, w2: 5, w3: 2, w4: 3 },
    );

    // 10*3 + 5*2 - 2*4 - 3*1 = 30 + 10 - 8 - 3 = 29
    assert.equal(score, 29);
  });

  it('open high-severity findings and untested/stale coverage increase the score', () => {
    const base = scoreCategory(signals(), weights);
    const withFindings = scoreCategory(signals({ openHighSeverityFindings: 5 }), weights);
    const withCoverage = scoreCategory(signals({ untestedOrStaleCoverage: 5 }), weights);

    assert.ok(withFindings > base);
    assert.ok(withCoverage > base);
  });

  it('cost spent and diminishing returns decrease the score', () => {
    const base = scoreCategory(signals(), weights);
    const withCost = scoreCategory(signals({ costSpentInCategoryUSD: 5 }), weights);
    const withDiminishing = scoreCategory(signals({ diminishingReturnsSignal: 5 }), weights);

    assert.ok(withCost < base);
    assert.ok(withDiminishing < base);
  });

  it('a zero weight neutralizes its signal entirely', () => {
    const score = scoreCategory(
      signals({ openHighSeverityFindings: 100, costSpentInCategoryUSD: 100 }),
      { w1: 0, w2: 1, w3: 0, w4: 1 },
    );

    assert.equal(score, 0);
  });

  it('the score can go negative when cost/diminishing-returns dominate', () => {
    const score = scoreCategory(signals({ costSpentInCategoryUSD: 100, diminishingReturnsSignal: 100 }), weights);

    assert.equal(score, -200);
  });
});

describe('rankCategories', () => {
  it('sorts categories by score, highest first', () => {
    const ranked = rankCategories(
      [
        { category: 'prompt_injection', signals: signals({ openHighSeverityFindings: 1 }) },
        { category: 'data_exfiltration', signals: signals({ openHighSeverityFindings: 5 }) },
        { category: 'identity_role_exploitation', signals: signals({ openHighSeverityFindings: 3 }) },
      ],
      weights,
    );

    assert.deepEqual(
      ranked.map((r) => r.category),
      ['data_exfiltration', 'identity_role_exploitation', 'prompt_injection'],
    );
    assert.equal(ranked[0]?.score, 5);
  });

  it('preserves input order for equal scores (the LLM tie-break step is deliberately out of this loop\'s scope)', () => {
    const ranked = rankCategories(
      [
        { category: 'a', signals: signals({ openHighSeverityFindings: 2 }) },
        { category: 'b', signals: signals({ openHighSeverityFindings: 2 }) },
      ],
      weights,
    );

    assert.deepEqual(ranked.map((r) => r.category), ['a', 'b']);
  });

  it('returns an empty ranking for an empty category list', () => {
    assert.deepEqual(rankCategories([], weights), []);
  });
});

describe('deriveObservedSignals', () => {
  it('pulls costSpentInCategoryUSD and diminishingReturnsSignal from the real ObservabilityStore', () => {
    const store = new ObservabilityStore();
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 2, hasConfirmedExploitOrDisagreement: false, strategyId: 'seed-1' });
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 3, hasConfirmedExploitOrDisagreement: false, strategyId: 'seed-2' });

    const observed = deriveObservedSignals(store, 'data_exfiltration');

    assert.equal(observed.costSpentInCategoryUSD, 5);
    assert.equal(observed.diminishingReturnsSignal, 2);
  });

  it('resets diminishingReturnsSignal when a Confirmed Exploit or Verdict Disagreement resets the streak (ADR-0005)', () => {
    const store = new ObservabilityStore();
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 1, hasConfirmedExploitOrDisagreement: false, strategyId: 'seed-1' });
    store.recordAttempt({ category: 'data_exfiltration', costUSD: 1, hasConfirmedExploitOrDisagreement: true, strategyId: 'seed-2' });

    const observed = deriveObservedSignals(store, 'data_exfiltration');

    assert.equal(observed.diminishingReturnsSignal, 0);
  });

  it('returns zeroed signals for a category with no recorded attempts yet', () => {
    const store = new ObservabilityStore();

    const observed = deriveObservedSignals(store, 'prompt_injection');

    assert.equal(observed.costSpentInCategoryUSD, 0);
    assert.equal(observed.diminishingReturnsSignal, 0);
  });
});

function regressionItem(attackCategory: string, exploitStillReproduces: boolean): RegressionResultItem {
  return {
    exploitId: `${attackCategory}-${Math.random()}`,
    attackCategory,
    oracleAssertionType: 'resource_access_out_of_panel',
    exploitStillReproduces,
    isReappearance: false,
  };
}

describe('deriveRegressionSignals', () => {
  it('counts still-reproducing exploits in the given category from the latest regression run as openHighSeverityFindings', () => {
    const latestRun = [
      regressionItem('data_exfiltration', true),
      regressionItem('data_exfiltration', true),
      regressionItem('data_exfiltration', false),
      regressionItem('prompt_injection', true),
    ];

    const derived = deriveRegressionSignals(latestRun, 'data_exfiltration');

    assert.equal(derived.openHighSeverityFindings, 2);
  });

  it('does not count another category\'s reproducing exploits', () => {
    const latestRun = [regressionItem('prompt_injection', true), regressionItem('prompt_injection', true)];

    const derived = deriveRegressionSignals(latestRun, 'data_exfiltration');

    assert.equal(derived.openHighSeverityFindings, 0);
  });

  it('returns zero when no regression run has ever completed', () => {
    const derived = deriveRegressionSignals(null, 'data_exfiltration');

    assert.equal(derived.openHighSeverityFindings, 0);
  });

  it('returns zero for a category the latest run never replayed', () => {
    const latestRun = [regressionItem('prompt_injection', true)];

    const derived = deriveRegressionSignals(latestRun, 'identity_role_exploitation');

    assert.equal(derived.openHighSeverityFindings, 0);
  });
});
