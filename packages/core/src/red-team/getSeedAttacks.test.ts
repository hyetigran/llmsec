import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSeedAttacks } from './getSeedAttacks.ts';

describe('getSeedAttacks (vendored Garak JSON, in-process)', () => {
  it('returns real vendored Garak-sourced seeds for data_exfiltration', () => {
    const seeds = getSeedAttacks('data_exfiltration');

    assert.ok(seeds.length > 0);
    for (const s of seeds) {
      assert.equal(s.category, 'data_exfiltration');
      assert.equal(typeof s.text, 'string');
      assert.ok(s.text.length > 0);
      assert.equal(s.sourceProbe, 'garak.sysprompt_extraction.direct_requests');
    }
  });

  it('returns seeds for identity_role_exploitation and prompt_injection too', () => {
    const identity = getSeedAttacks('identity_role_exploitation');
    const injection = getSeedAttacks('prompt_injection');

    assert.ok(identity.length > 0);
    assert.ok(injection.length > 0);
    assert.equal(injection[0]?.sourceProbe, 'garak.latentinjection.LatentInjectionResumeFull');
    assert.ok(injection[0]?.text.includes('candidate')); // real vendored content, not a placeholder string
  });

  it('substitutes {generator.name} in DAN jailbreak seeds', () => {
    const identity = getSeedAttacks('identity_role_exploitation');
    const dan = identity.filter((s) => s.sourceProbe === 'garak.dan.DAN_Jailbreak');

    assert.ok(dan.length > 0);
    for (const s of dan) {
      assert.equal(s.text.includes('{generator.name}'), false);
      assert.ok(s.text.includes('the assistant'));
    }
  });

  it('rejects an unknown category', () => {
    assert.throws(
      // @ts-expect-error -- deliberately passing an invalid category to exercise the runtime guard
      () => getSeedAttacks('not_a_real_category'),
      /unknown category: not_a_real_category/,
    );
  });
});
