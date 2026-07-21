import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

describe('validateContract — campaign-assignment', () => {
  it('accepts a valid campaign assignment', () => {
    const result = validateContract('campaign-assignment', {
      contractVersion: '1.0.0',
      campaignId: '11111111-1111-1111-1111-111111111111',
      attackCategory: 'data_exfiltration',
      targetId: 'openemr-copilot-local',
      gates: {
        dollarCeiling: 5,
        noSignalHaltThreshold: 10,
        noveltyFloor: { minDistinctStrategies: 3 },
      },
      issuedAt: '2026-07-21T00:00:00.000Z',
    });

    assert.equal(result.valid, true);
  });

  it('rejects a campaign assignment missing the required gates', () => {
    const result = validateContract('campaign-assignment', {
      contractVersion: '1.0.0',
      campaignId: '11111111-1111-1111-1111-111111111111',
      attackCategory: 'data_exfiltration',
      targetId: 'openemr-copilot-local',
      issuedAt: '2026-07-21T00:00:00.000Z',
    });

    assert.equal(result.valid, false);
  });
});
