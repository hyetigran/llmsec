import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getSeedAttacks } from './getSeedAttacks.ts';

describe('getSeedAttacks (unit, injected process runner)', () => {
  it('parses stdout JSON into SeedAttack[] on a successful run', async () => {
    const seeds = [{ category: 'data_exfiltration', sourceProbe: 'test.probe', text: 'hi' }];
    const runProcess = async () => ({ stdout: JSON.stringify(seeds), stderr: '', exitCode: 0 });

    const result = await getSeedAttacks('data_exfiltration', runProcess);

    assert.deepEqual(result, seeds);
  });

  it('throws with the script\'s stderr message when the process exits non-zero', async () => {
    const runProcess = async () => ({
      stdout: '',
      stderr: JSON.stringify({ error: 'unknown category: bogus', knownCategories: ['data_exfiltration'] }),
      exitCode: 1,
    });

    await assert.rejects(
      () => getSeedAttacks('data_exfiltration', runProcess),
      /unknown category: bogus/,
    );
  });
});
