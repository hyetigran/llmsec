import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createAnthropicClientFromEnv } from './anthropicClient.ts';

const ENV_VAR = 'LLMSEC_TEST_ANTHROPIC_KEY';

describe('createAnthropicClientFromEnv', () => {
  it('throws when the named env var is unset', () => {
    delete process.env[ENV_VAR];
    assert.throws(() => createAnthropicClientFromEnv(ENV_VAR), /Missing required environment variable: LLMSEC_TEST_ANTHROPIC_KEY/);
  });

  it('throws when the named env var is set but empty', () => {
    process.env[ENV_VAR] = '';
    try {
      assert.throws(() => createAnthropicClientFromEnv(ENV_VAR), /Missing required environment variable/);
    } finally {
      delete process.env[ENV_VAR];
    }
  });

  it('returns a real client (with a callable messages.create) when the env var is set', () => {
    process.env[ENV_VAR] = 'sk-ant-test-not-a-real-key';
    try {
      const client = createAnthropicClientFromEnv(ENV_VAR);
      assert.equal(typeof client.messages.create, 'function');
    } finally {
      delete process.env[ENV_VAR];
    }
  });
});
