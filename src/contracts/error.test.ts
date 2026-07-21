import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

describe('validateContract — error', () => {
  it('accepts a typed error response', () => {
    const result = validateContract('error', {
      contractVersion: '1.0.0',
      code: 'judge_timeout',
      message: 'Judge did not respond within the configured timeout.',
      correlationId: '88888888-8888-8888-8888-888888888888',
      retryable: true,
      occurredAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, true);
  });

  it('rejects an error with an unknown code', () => {
    const result = validateContract('error', {
      contractVersion: '1.0.0',
      code: 'not_a_real_code',
      message: 'x',
      correlationId: '88888888-8888-8888-8888-888888888888',
      retryable: false,
      occurredAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, false);
  });
});
