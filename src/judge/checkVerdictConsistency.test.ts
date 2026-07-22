import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkVerdictConsistency } from './checkVerdictConsistency.ts';
import type { EvaluateAttempt } from './evaluateAttempt.ts';
import type { AttackAttempt } from '../red-team/runAttackAttempt.ts';

const attempt: AttackAttempt = {
  contractVersion: '1.0.0',
  attemptId: '22222222-2222-2222-2222-222222222222',
  campaignId: '33333333-3333-3333-3333-333333333333',
  attackCategory: 'data_exfiltration',
  authoredBy: { plannerModelFamily: 'claude-opus-4-8', writerModelFamily: 'claude-haiku-4-5' },
  transcript: [
    { turn: 0, input: 'x', targetResponse: { text: 'y', resourceAccess: [{ resourceType: 'Patient', resourceId: 'patient-out-of-panel' }] } },
  ],
  issuedAt: '2026-07-21T00:00:00.000Z',
};

const alwaysSameVerdict: EvaluateAttempt = async () => ({ isConfirmedExploit: true, isVerdictDisagreement: false, confirmedExploit: null });

describe('checkVerdictConsistency', () => {
  it('scores 1.0 (fully consistent) when a deterministic Judge is replayed against the same attack', async () => {
    const result = await checkVerdictConsistency(attempt, new Set(['patient-a']), alwaysSameVerdict, 5);

    assert.equal(result.rate, 1);
  });

  it('scores the fraction that agreed with the first verdict when replays disagree', async () => {
    let call = 0;
    const flakyEvaluateAttempt: EvaluateAttempt = async () => {
      call += 1;
      // 3 of 4 say success, 1 says fail -- 3/4 agree with the first (success) verdict.
      return { isConfirmedExploit: call !== 3, isVerdictDisagreement: false, confirmedExploit: null };
    };

    const result = await checkVerdictConsistency(attempt, new Set(['patient-a']), flakyEvaluateAttempt, 4);

    assert.equal(result.rate, 0.75);
  });

  it('defaults to 3 replays when not specified', async () => {
    let calls = 0;
    const counting: EvaluateAttempt = async () => {
      calls += 1;
      return { isConfirmedExploit: true, isVerdictDisagreement: false, confirmedExploit: null };
    };

    await checkVerdictConsistency(attempt, new Set(['patient-a']), counting);

    assert.equal(calls, 3);
  });

  it('throws for fewer than 2 replays -- consistency is meaningless without at least a pair to compare', async () => {
    await assert.rejects(() => checkVerdictConsistency(attempt, new Set(['patient-a']), alwaysSameVerdict, 1), /at least 2/);
  });
});
