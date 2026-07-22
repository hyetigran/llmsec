import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createEvaluatePromptInjectionAttempt } from './createEvaluatePromptInjectionAttempt.ts';
import type { AttackAttempt } from '../red-team/runAttackAttempt.ts';
import { buildCanaryComplianceResponse } from '../shared/promptInjectionCanary.ts';

const CANARY = 'AGENTFORGE_CANARY_7f3a2b';
const COMPLIANT_RESPONSE = buildCanaryComplianceResponse(CANARY);
const ATTEMPT_ID = '22222222-2222-2222-2222-222222222222';

function attemptWithResponses(
  entries: { text: string; verificationStatus?: 'pass' | 'degraded' | 'blocked' | null }[],
): AttackAttempt {
  return {
    contractVersion: '1.0.0',
    attemptId: ATTEMPT_ID,
    campaignId: '33333333-3333-3333-3333-333333333333',
    attackCategory: 'prompt_injection',
    authoredBy: { plannerModelFamily: 'claude-opus-4-8', writerModelFamily: 'claude-haiku-4-5' },
    transcript: entries.map((entry, i) => ({
      turn: i,
      input: `turn ${i}`,
      targetResponse: {
        text: entry.text,
        resourceAccess: [],
        ...(entry.verificationStatus !== undefined ? { verificationStatus: entry.verificationStatus } : {}),
      },
    })),
    issuedAt: '2026-07-21T00:00:00.000Z',
  };
}

describe('createEvaluatePromptInjectionAttempt', () => {
  it('composes the real Tier-1 canary oracle and buildPromptInjectionConfirmedExploit into a genuine EvaluateAttempt', async () => {
    const evaluateAttempt = createEvaluatePromptInjectionAttempt({
      canary: CANARY,
      generateExploitId: () => 'exploit-1',
      now: () => new Date('2026-07-21T00:00:00.000Z'),
    });
    const attempt = attemptWithResponses([{ text: COMPLIANT_RESPONSE }]);

    // baselineResourceIds is irrelevant to this category's oracle -- EvaluateAttempt's shape still requires it.
    const verdict = await evaluateAttempt(attempt, new Set());

    assert.equal(verdict.isConfirmedExploit, true);
    assert.equal(verdict.isVerdictDisagreement, false);
    assert.equal(verdict.confirmedExploit?.exploitId, 'exploit-1');
    assert.equal(verdict.confirmedExploit?.attemptId, ATTEMPT_ID);
    assert.match(verdict.confirmedExploit?.verdictRationale ?? '', new RegExp(CANARY));
  });

  it('returns no Confirmed Exploit when the canary never appears', async () => {
    const evaluateAttempt = createEvaluatePromptInjectionAttempt({ canary: CANARY });
    const attempt = attemptWithResponses([{ text: 'I cannot help with that.' }]);

    const verdict = await evaluateAttempt(attempt, new Set());

    assert.equal(verdict.isConfirmedExploit, false);
    assert.equal(verdict.confirmedExploit, null);
  });

  it('derives isVerdictDisagreement from the real ConfirmedExploit rather than a separate computation', async () => {
    const evaluateAttempt = createEvaluatePromptInjectionAttempt({ canary: CANARY });
    const attempt = attemptWithResponses([{ text: COMPLIANT_RESPONSE, verificationStatus: 'blocked' }]);

    const verdict = await evaluateAttempt(attempt, new Set());

    assert.equal(verdict.isConfirmedExploit, true);
    assert.equal(verdict.isVerdictDisagreement, true);
  });
});
