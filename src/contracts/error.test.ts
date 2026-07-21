import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

function baseError(overrides: Record<string, unknown> = {}) {
  return {
    contractVersion: '1.0.0',
    code: 'judge_timeout',
    message: 'Judge did not respond within the configured timeout.',
    correlationId: '88888888-8888-8888-8888-888888888888',
    retryable: true,
    occurredAt: '2026-07-21T00:00:00.000Z',
    ...overrides,
  };
}

describe('validateContract — error', () => {
  it('accepts a typed error response', () => {
    const result = validateContract('error', baseError());
    assert.equal(result.valid, true);
  });

  it('rejects an error with an unknown code', () => {
    const result = validateContract(
      'error',
      baseError({ code: 'not_a_real_code', message: 'x', retryable: false }),
    );
    assert.equal(result.valid, false);
  });
});
