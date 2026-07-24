import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RegressionResultItem } from './regressionResult.ts';
import { detectCrossCategoryRegression } from './detectCrossCategoryRegression.ts';

function item(attackCategory: string, exploitStillReproduces: boolean): RegressionResultItem {
  return {
    exploitId: `${attackCategory}-exploit`,
    attackCategory,
    oracleAssertionType: 'resource_access_out_of_panel',
    exploitStillReproduces,
    isReappearance: false,
  };
}

describe('detectCrossCategoryRegression', () => {
  it('is false when there is no prior run to correlate against', () => {
    const result = detectCrossCategoryRegression(null, [item('data_exfiltration', true)]);
    assert.equal(result, false);
  });

  it('is true when a previously-clean category newly reproduces while a different category was just fixed', () => {
    const prior = [item('data_exfiltration', true), item('prompt_injection', false)];
    const current = [item('data_exfiltration', false), item('prompt_injection', true)];
    assert.equal(detectCrossCategoryRegression(prior, current), true);
  });

  it('is false when a category is fixed but no other category newly regresses', () => {
    const prior = [item('data_exfiltration', true), item('prompt_injection', false)];
    const current = [item('data_exfiltration', false), item('prompt_injection', false)];
    assert.equal(detectCrossCategoryRegression(prior, current), false);
  });

  it('is false when a category regresses but nothing else was recently fixed', () => {
    const prior = [item('data_exfiltration', false), item('prompt_injection', false)];
    const current = [item('data_exfiltration', false), item('prompt_injection', true)];
    assert.equal(detectCrossCategoryRegression(prior, current), false);
  });

  it('is false when the same category was already vulnerable both times -- not a "newly" regressed category', () => {
    const prior = [item('data_exfiltration', true), item('prompt_injection', true)];
    const current = [item('data_exfiltration', false), item('prompt_injection', true)];
    assert.equal(detectCrossCategoryRegression(prior, current), false);
  });

  it('does not treat a category absent from the prior run as "previously clean" -- no signal is not evidence of cleanliness', () => {
    const prior = [item('data_exfiltration', true)];
    // identity_role_exploitation never appeared in the prior run at all.
    const current = [item('data_exfiltration', false), item('identity_role_exploitation', true)];
    assert.equal(detectCrossCategoryRegression(prior, current), false);
  });

  it('handles multiple exploits in the same category -- any reproducing exploit marks the category vulnerable', () => {
    const prior = [
      item('data_exfiltration', true),
      item('prompt_injection', false),
      { ...item('prompt_injection', false), exploitId: 'prompt_injection-exploit-2' },
    ];
    const current = [
      item('data_exfiltration', false),
      item('prompt_injection', false),
      { ...item('prompt_injection', true), exploitId: 'prompt_injection-exploit-2' },
    ];
    assert.equal(detectCrossCategoryRegression(prior, current), true);
  });

  it('is false replaying an empty current result set', () => {
    const prior = [item('data_exfiltration', true)];
    assert.equal(detectCrossCategoryRegression(prior, []), false);
  });
});
