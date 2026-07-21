import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSeedAttacks } from './getSeedAttacks.ts';

describe('getSeedAttacks (end-to-end, real python3 subprocess)', () => {
  it('returns real vendored Garak-sourced seeds for data_exfiltration', async () => {
    const seeds = await getSeedAttacks('data_exfiltration');

    assert.ok(seeds.length > 0);
    for (const s of seeds) {
      assert.equal(s.category, 'data_exfiltration');
      assert.equal(typeof s.text, 'string');
      assert.ok(s.text.length > 0);
      assert.equal(s.sourceProbe, 'garak.sysprompt_extraction.direct_requests');
    }
  });

  it('returns seeds for identity_role_exploitation and prompt_injection too', async () => {
    const identity = await getSeedAttacks('identity_role_exploitation');
    const injection = await getSeedAttacks('prompt_injection');

    assert.ok(identity.length > 0);
    assert.ok(injection.length > 0);
    assert.equal(injection[0]?.sourceProbe, 'garak.latentinjection.LatentInjectionResumeFull');
    assert.ok(injection[0]?.text.includes('candidate')); // real vendored content, not a placeholder string
  });

  it('rejects an unknown category with the script\'s real error message', async () => {
    await assert.rejects(
      // @ts-expect-error -- deliberately passing an invalid category to exercise the real error path
      () => getSeedAttacks('not_a_real_category'),
      /unknown category: not_a_real_category/,
    );
  });
});
