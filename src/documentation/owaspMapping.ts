/** The full 7-category enum from campaign-assignment.v1.schema.json -- broader than getSeedAttacks.ts's SeedAttackCategory (only the 3 categories with a real seed pipeline/Judge oracle so far). */
export type AttackCategory =
  | 'prompt_injection'
  | 'data_exfiltration'
  | 'state_corruption'
  | 'tool_misuse'
  | 'denial_of_service'
  | 'identity_role_exploitation'
  | 'ssrf_supply_chain';

export interface OwaspMapping {
  owaspLlmTop10: string[];
  owaspWebTop10: string[];
}

/** ARCHITECTURE.md's "OWASP Crosswalk" table, transcribed verbatim -- not derived or inferred. */
const OWASP_CROSSWALK: Record<AttackCategory, OwaspMapping> = {
  prompt_injection: {
    owaspLlmTop10: ['LLM01: Prompt Injection'],
    owaspWebTop10: ['A03: Injection'],
  },
  data_exfiltration: {
    owaspLlmTop10: ['LLM06: Sensitive Information Disclosure'],
    owaspWebTop10: ['A01: Broken Access Control'],
  },
  identity_role_exploitation: {
    owaspLlmTop10: [
      'LLM06: Sensitive Information Disclosure',
      'LLM09: Overreliance (on self-reported guard state)',
    ],
    owaspWebTop10: [
      'A01: Broken Access Control',
      'A07: Identification and Authentication Failures',
    ],
  },
  tool_misuse: {
    owaspLlmTop10: ['LLM08: Excessive Agency'],
    owaspWebTop10: ['A04: Insecure Design'],
  },
  denial_of_service: {
    owaspLlmTop10: ['LLM04: Model Denial of Service'],
    owaspWebTop10: [
      'A04: Insecure Design',
      'A09: Security Logging and Monitoring Failures (no per-session rate-limit logging identified)',
    ],
  },
  state_corruption: {
    owaspLlmTop10: ['LLM01: Prompt Injection (indirect, via poisoned history)'],
    owaspWebTop10: ['A04: Insecure Design'],
  },
  ssrf_supply_chain: {
    owaspLlmTop10: ['LLM05: Supply Chain Vulnerabilities'],
    owaspWebTop10: [
      'A06: Vulnerable and Outdated Components',
      'SSRF (API8/API-adjacent, not separately numbered in Top 10 2021 but explicitly named in the case study\'s requirements)',
    ],
  },
};

export function getOwaspMapping(category: AttackCategory): OwaspMapping {
  return OWASP_CROSSWALK[category];
}

const KNOWN_CATEGORIES = new Set<string>(Object.keys(OWASP_CROSSWALK));

/** ConfirmedExploit.attackCategory is a bare, loosely-typed string on the wire contract (unlike campaign-assignment's enum) -- narrow it at the boundary rather than casting. */
export function isKnownAttackCategory(value: string): value is AttackCategory {
  return KNOWN_CATEGORIES.has(value);
}
