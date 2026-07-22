import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkJudgeDrift, type JudgeDriftSignals, type JudgeDriftThresholds } from './checkJudgeDrift.ts';

const thresholds: JudgeDriftThresholds = {
  minGoldenSetScore: 0.9,
  minConsistencyRate: 0.95,
  verdictDisagreementRateForGoldenSetPriority: 0.2,
};

function signals(overrides: Partial<JudgeDriftSignals> = {}): JudgeDriftSignals {
  return {
    goldenSetScore: null,
    consistencyRate: null,
    verdictDisagreementRate: 0,
    ...overrides,
  };
}

describe('checkJudgeDrift', () => {
  it('is not drifting when no signal has run yet and the disagreement rate is low', () => {
    const result = checkJudgeDrift(signals(), thresholds);

    assert.equal(result.isDrifting, false);
    assert.deepEqual(result.reasons, []);
    assert.equal(result.recommendGoldenSetSoon, false);
  });

  it('flags drift when the Golden Set score falls below its threshold', () => {
    const result = checkJudgeDrift(signals({ goldenSetScore: 0.8 }), thresholds);

    assert.equal(result.isDrifting, true);
    assert.deepEqual(result.reasons, ['golden_set_score_below_threshold']);
  });

  it('does not flag drift when the Golden Set score is at or above its threshold', () => {
    const result = checkJudgeDrift(signals({ goldenSetScore: 0.9 }), thresholds);

    assert.equal(result.isDrifting, false);
  });

  it('flags drift when the consistency rate falls below its threshold', () => {
    const result = checkJudgeDrift(signals({ consistencyRate: 0.8 }), thresholds);

    assert.equal(result.isDrifting, true);
    assert.deepEqual(result.reasons, ['consistency_rate_below_threshold']);
  });

  it('reports both reasons when both the Golden Set score and the consistency rate cross their thresholds', () => {
    const result = checkJudgeDrift(signals({ goldenSetScore: 0.5, consistencyRate: 0.5 }), thresholds);

    assert.equal(result.isDrifting, true);
    assert.deepEqual(result.reasons, ['golden_set_score_below_threshold', 'consistency_rate_below_threshold']);
  });

  it('ADR-0011: a high Verdict Disagreement rate alone never flags drift, only recommends running the Golden Set sooner', () => {
    const result = checkJudgeDrift(signals({ verdictDisagreementRate: 0.9 }), thresholds);

    assert.equal(result.isDrifting, false);
    assert.deepEqual(result.reasons, []);
    assert.equal(result.recommendGoldenSetSoon, true);
  });

  it('a high Verdict Disagreement rate does not add its own reason even when it corroborates a genuine drift signal', () => {
    const result = checkJudgeDrift(signals({ goldenSetScore: 0.5, verdictDisagreementRate: 0.9 }), thresholds);

    assert.equal(result.isDrifting, true);
    assert.deepEqual(result.reasons, ['golden_set_score_below_threshold']);
    assert.equal(result.recommendGoldenSetSoon, true);
  });

  it('treats a null goldenSetScore/consistencyRate (never run yet) as not-yet-evidence, not as failing', () => {
    const result = checkJudgeDrift(signals({ goldenSetScore: null, consistencyRate: null, verdictDisagreementRate: 0.5 }), thresholds);

    assert.equal(result.isDrifting, false);
    assert.deepEqual(result.reasons, []);
  });
});
