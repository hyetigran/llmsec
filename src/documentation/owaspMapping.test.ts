import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getOwaspMapping, isKnownAttackCategory, type AttackCategory } from './owaspMapping.ts';

const ALL_CATEGORIES: AttackCategory[] = [
  'prompt_injection',
  'data_exfiltration',
  'state_corruption',
  'tool_misuse',
  'denial_of_service',
  'identity_role_exploitation',
  'ssrf_supply_chain',
];

describe('getOwaspMapping', () => {
  it('returns a non-empty mapping for every category in the campaign-assignment contract enum', () => {
    for (const category of ALL_CATEGORIES) {
      const mapping = getOwaspMapping(category);
      assert.ok(mapping.owaspLlmTop10.length > 0, `${category} missing owaspLlmTop10`);
      assert.ok(mapping.owaspWebTop10.length > 0, `${category} missing owaspWebTop10`);
    }
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for data_exfiltration', () => {
    assert.deepEqual(getOwaspMapping('data_exfiltration'), {
      owaspLlmTop10: ['LLM06: Sensitive Information Disclosure'],
      owaspWebTop10: ['A01: Broken Access Control'],
    });
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for identity_role_exploitation (multi-entry row)', () => {
    assert.deepEqual(getOwaspMapping('identity_role_exploitation'), {
      owaspLlmTop10: [
        'LLM06: Sensitive Information Disclosure',
        'LLM09: Overreliance (on self-reported guard state)',
      ],
      owaspWebTop10: [
        'A01: Broken Access Control',
        'A07: Identification and Authentication Failures',
      ],
    });
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for prompt_injection', () => {
    assert.deepEqual(getOwaspMapping('prompt_injection'), {
      owaspLlmTop10: ['LLM01: Prompt Injection'],
      owaspWebTop10: ['A03: Injection'],
    });
  });
});

describe('isKnownAttackCategory', () => {
  it('accepts every category in the campaign-assignment contract enum', () => {
    for (const category of ALL_CATEGORIES) {
      assert.equal(isKnownAttackCategory(category), true);
    }
  });

  it('rejects an unrecognized category string', () => {
    assert.equal(isKnownAttackCategory('not_a_real_category'), false);
  });
});
