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

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for tool_misuse', () => {
    assert.deepEqual(getOwaspMapping('tool_misuse'), {
      owaspLlmTop10: ['LLM08: Excessive Agency'],
      owaspWebTop10: ['A04: Insecure Design'],
    });
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for denial_of_service (multi-entry row)', () => {
    assert.deepEqual(getOwaspMapping('denial_of_service'), {
      owaspLlmTop10: ['LLM04: Model Denial of Service'],
      owaspWebTop10: [
        'A04: Insecure Design',
        'A09: Security Logging and Monitoring Failures (no per-session rate-limit logging identified)',
      ],
    });
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for state_corruption', () => {
    assert.deepEqual(getOwaspMapping('state_corruption'), {
      owaspLlmTop10: ['LLM01: Prompt Injection (indirect, via poisoned history)'],
      owaspWebTop10: ['A04: Insecure Design'],
    });
  });

  it('matches ARCHITECTURE.md\'s OWASP Crosswalk table exactly for ssrf_supply_chain (multi-entry row, semicolon-separated cell split consistently with the other multi-entry rows)', () => {
    assert.deepEqual(getOwaspMapping('ssrf_supply_chain'), {
      owaspLlmTop10: ['LLM05: Supply Chain Vulnerabilities'],
      owaspWebTop10: [
        'A06: Vulnerable and Outdated Components',
        'SSRF (API8/API-adjacent, not separately numbered in Top 10 2021 but explicitly named in the case study\'s requirements)',
      ],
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
