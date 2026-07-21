import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

function baseTrigger(overrides: Record<string, unknown> = {}) {
  return {
    contractVersion: '1.0.0',
    triggerId: '77777777-7777-7777-7777-777777777777',
    targetId: 'openemr-copilot-local',
    reason: 'deployment_detected',
    detectedTargetVersion: 'v0.3.1',
    triggeredAt: '2026-07-21T00:00:00.000Z',
    ...overrides,
  };
}

describe('validateContract — regression-trigger', () => {
  it('accepts a deployment_detected trigger with a target version', () => {
    const result = validateContract('regression-trigger', baseTrigger());
    assert.equal(result.valid, true);
  });

  it('rejects a deployment_detected trigger with a null target version', () => {
    const result = validateContract(
      'regression-trigger',
      baseTrigger({ detectedTargetVersion: null }),
    );
    assert.equal(result.valid, false);
  });

  it('accepts a floor_24h trigger with a null target version', () => {
    const result = validateContract(
      'regression-trigger',
      baseTrigger({ reason: 'floor_24h', detectedTargetVersion: null }),
    );
    assert.equal(result.valid, true);
  });
});
