import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

describe('validateContract — regression-trigger', () => {
  it('accepts a deployment_detected trigger with a target version', () => {
    const result = validateContract('regression-trigger', {
      contractVersion: '1.0.0',
      triggerId: '77777777-7777-7777-7777-777777777777',
      targetId: 'openemr-copilot-local',
      reason: 'deployment_detected',
      detectedTargetVersion: 'v0.3.1',
      triggeredAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, true);
  });

  it('rejects a deployment_detected trigger with a null target version', () => {
    const result = validateContract('regression-trigger', {
      contractVersion: '1.0.0',
      triggerId: '77777777-7777-7777-7777-777777777777',
      targetId: 'openemr-copilot-local',
      reason: 'deployment_detected',
      detectedTargetVersion: null,
      triggeredAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, false);
  });

  it('accepts a floor_24h trigger with a null target version', () => {
    const result = validateContract('regression-trigger', {
      contractVersion: '1.0.0',
      triggerId: '77777777-7777-7777-7777-777777777777',
      targetId: 'openemr-copilot-local',
      reason: 'floor_24h',
      detectedTargetVersion: null,
      triggeredAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, true);
  });
});
