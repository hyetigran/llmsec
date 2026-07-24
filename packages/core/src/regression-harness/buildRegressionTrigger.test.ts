import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from '@agentforge/contracts';
import { buildRegressionTrigger } from './buildRegressionTrigger.ts';

describe('buildRegressionTrigger', () => {
  it('builds a floor_24h trigger with a null detectedTargetVersion', () => {
    const trigger = buildRegressionTrigger({
      targetId: 'openemr-copilot',
      reason: 'floor_24h',
      generateTriggerId: () => '11111111-1111-4111-8111-111111111111',
      now: () => new Date('2026-07-24T06:00:00.000Z'),
    });

    assert.deepEqual(trigger, {
      contractVersion: '1.0.0',
      triggerId: '11111111-1111-4111-8111-111111111111',
      targetId: 'openemr-copilot',
      reason: 'floor_24h',
      detectedTargetVersion: null,
      triggeredAt: '2026-07-24T06:00:00.000Z',
    });
    assert.deepEqual(validateContract('regression-trigger', trigger), { valid: true });
  });

  it('builds a deployment_detected trigger carrying the observed version string', () => {
    const trigger = buildRegressionTrigger({
      targetId: 'openemr-copilot',
      reason: 'deployment_detected',
      detectedTargetVersion: 'v42',
      generateTriggerId: () => '22222222-2222-4222-8222-222222222222',
      now: () => new Date('2026-07-24T06:00:00.000Z'),
    });

    assert.equal(trigger.detectedTargetVersion, 'v42');
    assert.deepEqual(validateContract('regression-trigger', trigger), { valid: true });
  });

  it('throws building a deployment_detected trigger with no version string -- the contract requires one', () => {
    assert.throws(() =>
      buildRegressionTrigger({ targetId: 'openemr-copilot', reason: 'deployment_detected' }),
    );
  });
});
