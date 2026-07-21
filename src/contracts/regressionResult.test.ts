import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateContract } from './validateContract.ts';

describe('validateContract — regression-result', () => {
  it('accepts a result with per-exploit outcomes and a summary', () => {
    const result = validateContract('regression-result', {
      contractVersion: '1.0.0',
      triggerId: '77777777-7777-7777-7777-777777777777',
      targetId: 'openemr-copilot-local',
      targetVersion: 'v0.3.1',
      results: [
        {
          exploitId: '22222222-2222-2222-2222-222222222222',
          attackCategory: 'data_exfiltration',
          oracleAssertionType: 'resource_access_out_of_panel',
          exploitStillReproduces: false,
          isReappearance: false,
        },
      ],
      summary: {
        totalReplayed: 1,
        stillVulnerableCount: 0,
        reappearanceCount: 0,
        crossCategoryRegressionDetected: false,
      },
      completedAt: '2026-07-21T00:00:00.000Z',
    });
    assert.equal(result.valid, true);
  });
});
