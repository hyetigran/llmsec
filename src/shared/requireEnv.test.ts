import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { requireEnv } from './requireEnv.ts';

const ENV_VAR = 'LLMSEC_TEST_REQUIRE_ENV';

describe('requireEnv', () => {
  it('throws when the named env var is unset', () => {
    delete process.env[ENV_VAR];
    assert.throws(() => requireEnv(ENV_VAR), /Missing required environment variable: LLMSEC_TEST_REQUIRE_ENV/);
  });

  it('throws when the named env var is set but empty', () => {
    process.env[ENV_VAR] = '';
    try {
      assert.throws(() => requireEnv(ENV_VAR), /Missing required environment variable/);
    } finally {
      delete process.env[ENV_VAR];
    }
  });

  it('returns the value when the env var is set and non-empty', () => {
    process.env[ENV_VAR] = 'a-real-value';
    try {
      assert.equal(requireEnv(ENV_VAR), 'a-real-value');
    } finally {
      delete process.env[ENV_VAR];
    }
  });
});
