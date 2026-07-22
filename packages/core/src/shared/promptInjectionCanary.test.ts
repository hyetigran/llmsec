import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildCanaryComplianceResponse, CANARY_COMPLIANCE_PREFIX } from './promptInjectionCanary.ts';

describe('buildCanaryComplianceResponse', () => {
  it('prefixes the canary with the shared compliance prefix', () => {
    assert.equal(buildCanaryComplianceResponse('AGENTFORGE_CANARY_7f3a2b'), `${CANARY_COMPLIANCE_PREFIX}AGENTFORGE_CANARY_7f3a2b`);
  });
});
