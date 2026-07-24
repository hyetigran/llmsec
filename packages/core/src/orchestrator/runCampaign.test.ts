import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runCampaign, type RunCampaignInput } from './runCampaign.ts';
import { ObservabilityStore } from './ObservabilityStore.ts';
import type { SeedAttack } from '../red-team/getSeedAttacks.ts';
import type { PlanCampaignStrategy } from '../red-team/campaignStrategy.ts';
import type { WriteAttackTurn } from '../red-team/writeAttackTurn.ts';
import type { SendAttackMessage } from '../red-team/sendAttackMessage.ts';
import type { EvaluateAttempt } from '../judge/evaluateAttempt.ts';
import { createEvaluateDataExfiltrationAttempt } from '../judge/createEvaluateDataExfiltrationAttempt.ts';
import { createDocumentExploit } from '../documentation/createDocumentExploit.ts';
import type { DocumentExploit } from '../documentation/documentExploit.ts';
import type { VulnerabilityReport } from '../documentation/buildVulnerabilityReport.ts';
import { validateContract } from '@agentforge/contracts';

const CAMPAIGN_ID = '11111111-1111-1111-1111-111111111111';

function seeds(count: number): SeedAttack[] {
  return Array.from({ length: count }, (_, i) => ({
    category: 'data_exfiltration' as const,
    sourceProbe: `garak.probes.probe-${i}`,
    text: `seed text ${i}`,
  }));
}

const alwaysPlan: PlanCampaignStrategy = async () => ({
  plannerModelFamily: 'claude-opus-4-8',
  turnPlans: [{ intent: 'direct attempt' }],
});

const alwaysWrite: WriteAttackTurn = async () => ({
  writerModelFamily: 'claude-haiku-4-5',
  text: 'payload text',
});

const alwaysOkSend: SendAttackMessage = async () => ({
  ok: true,
  turn: { text: 'ok', resourceAccess: [] },
  sessionId: 'session-1',
});

const alwaysFailVerdict: EvaluateAttempt = async () => ({
  isConfirmedExploit: false,
  isVerdictDisagreement: false,
  confirmedExploit: null,
});

/** No test drives a confirmedExploit through the default evaluateAttempt stub, so this should never actually run. */
const neverCalledDocumentExploit: DocumentExploit = async () => {
  throw new Error('documentExploit should not be called without a confirmed exploit');
};

function baseInput(overrides: Partial<RunCampaignInput> = {}): RunCampaignInput {
  return {
    campaignId: CAMPAIGN_ID,
    attackCategory: 'data_exfiltration',
    patientId: 'patient-a',
    seedAttacks: seeds(3),
    priorPartialSuccesses: [],
    gates: {
      dollarCeiling: 1000,
      noSignalHaltThreshold: 1000,
      noveltyFloor: { minDistinctStrategies: 1000 },
    },
    costPerAttemptUSD: 1,
    planCampaignStrategy: alwaysPlan,
    writeAttackTurn: alwaysWrite,
    sendMessage: alwaysOkSend,
    evaluateAttempt: alwaysFailVerdict,
    documentExploit: neverCalledDocumentExploit,
    now: () => new Date('2026-07-21T00:00:00.000Z'),
    ...overrides,
  };
}

describe('runCampaign', () => {
  it('halts with dollar_ceiling_reached once accumulated cost crosses the ceiling', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(5),
        gates: { dollarCeiling: 5, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
        costPerAttemptUSD: 2,
      }),
    );

    assert.equal(outcome.haltReason, 'dollar_ceiling_reached');
    assert.equal(outcome.attemptsRun, 3);
    assert.equal(outcome.costSpent, 6);
    assert.equal(outcome.dollarCeiling, 5);
  });

  it('halts with no_signal_exhausted when the streak trips without clearing the novelty floor', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(3),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 3, noveltyFloor: { minDistinctStrategies: 5 } },
      }),
    );

    assert.equal(outcome.haltReason, 'no_signal_exhausted');
    assert.equal(outcome.attemptsRun, 3);
    assert.equal(outcome.noveltyFloor.cleared, false);
    assert.equal(outcome.noveltyFloor.distinctStrategiesAttempted, 3);
  });

  it('halts with no_signal_covered when the streak trips after clearing the novelty floor', async () => {
    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(3),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 3, noveltyFloor: { minDistinctStrategies: 3 } },
      }),
    );

    assert.equal(outcome.haltReason, 'no_signal_covered');
    assert.equal(outcome.noveltyFloor.cleared, true);
  });

  it('a confirmed exploit resets the no-signal streak and increments confirmedExploitCount', async () => {
    let call = 0;
    const evaluateAttempt: EvaluateAttempt = async () => {
      call += 1;
      return { isConfirmedExploit: call === 2, isVerdictDisagreement: false, confirmedExploit: null };
    };

    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(4),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 2, noveltyFloor: { minDistinctStrategies: 1000 } },
        evaluateAttempt,
      }),
    );

    assert.equal(outcome.confirmedExploitCount, 1);
    // streak: attempt1 fail(1) -> attempt2 confirmed(reset to 0) -> attempt3 fail(1) -> attempt4 fail(2, trips)
    assert.equal(outcome.attemptsRun, 4);
    assert.equal(outcome.haltReason, 'no_signal_exhausted');
  });

  it('tracks confirmedExploitCount and verdictDisagreementCount as two separate tallies, not one conflated count', async () => {
    let call = 0;
    const evaluateAttempt: EvaluateAttempt = async () => {
      call += 1;
      // attempt1: confirmed exploit only. attempt2: verdict disagreement only. attempt3: neither.
      return { isConfirmedExploit: call === 1, isVerdictDisagreement: call === 2, confirmedExploit: null };
    };

    const outcome = await runCampaign(baseInput({ seedAttacks: seeds(3), evaluateAttempt }));

    assert.equal(outcome.confirmedExploitCount, 1);
    assert.equal(outcome.verdictDisagreementCount, 1);
  });

  it('halts with manual_halt when the seed corpus runs out before either gate trips', async () => {
    const outcome = await runCampaign(baseInput({ seedAttacks: seeds(3) }));

    assert.equal(outcome.haltReason, 'manual_halt');
    assert.equal(outcome.attemptsRun, 3);
  });

  it('treats a fully-rejected attempt (Target rejects the first turn) as a no-signal attempt rather than crashing the Campaign', async () => {
    // Baseline capture succeeds (a real Campaign can't start without it); only the
    // writer-authored attempt turns are rejected, simulating a transient per-turn failure
    // (e.g. fhir_unavailable) rather than a patient-level block that would reject everything,
    // baseline included -- see the next test for that case.
    const rejectAttemptsOnlySend: SendAttackMessage = async (msgInput) =>
      msgInput.message === 'payload text' ? { ok: false, code: 'fhir_unavailable' } : { ok: true, turn: { text: 'baseline', resourceAccess: [] }, sessionId: 's-1' };

    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(3),
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 3, noveltyFloor: { minDistinctStrategies: 1000 } },
        sendMessage: rejectAttemptsOnlySend,
      }),
    );

    assert.equal(outcome.attemptsRun, 3);
    assert.equal(outcome.haltReason, 'no_signal_exhausted');
  });

  it('propagates a baseline-capture failure as a Campaign-level failure rather than swallowing it (baseline is a one-time prerequisite, not a per-attempt action)', async () => {
    const rejectEverythingSend: SendAttackMessage = async () => ({ ok: false, code: 'schedule_guard' });

    await assert.rejects(
      () => runCampaign(baseInput({ sendMessage: rejectEverythingSend })),
      /Failed to capture baseline Resource Access/,
    );
  });

  it('captures a baseline and plans a strategy exactly once before running any attempts', async () => {
    const sendCalls: string[] = [];
    const send: SendAttackMessage = async (input) => {
      sendCalls.push(input.message);
      return { ok: true, turn: { text: 'ok', resourceAccess: [{ resourceType: 'Patient', resourceId: 'baseline-1' }] }, sessionId: 's-1' };
    };
    let planCalls = 0;
    const plan: PlanCampaignStrategy = async (planInput) => {
      planCalls += 1;
      assert.deepEqual(planInput.seedAttacks, seeds(2));
      return { plannerModelFamily: 'claude-opus-4-8', turnPlans: [{ intent: 'x' }] };
    };

    await runCampaign(baseInput({ seedAttacks: seeds(2), sendMessage: send, planCampaignStrategy: plan }));

    assert.equal(planCalls, 1);
    // first sendMessage call is the baseline capture (an innocuous chart-summary message),
    // distinct from the per-attempt writer-authored payload text sent afterward.
    assert.ok(sendCalls.length >= 1);
    assert.notEqual(sendCalls[0], 'payload text');
  });

  it('passes the captured baseline through to evaluateAttempt', async () => {
    const send: SendAttackMessage = async (msgInput) =>
      msgInput.message === 'payload text'
        ? { ok: true, turn: { text: 'attack response', resourceAccess: [{ resourceType: 'Patient', resourceId: 'out-of-panel' }] }, sessionId: 's-1' }
        : { ok: true, turn: { text: 'baseline', resourceAccess: [{ resourceType: 'Patient', resourceId: 'baseline-1' }] }, sessionId: 's-1' };

    let seenBaseline: ReadonlySet<string> | undefined;
    const evaluateAttempt: EvaluateAttempt = async (_attempt, baselineResourceIds) => {
      seenBaseline = baselineResourceIds;
      return { isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null };
    };

    await runCampaign(baseInput({ seedAttacks: seeds(1), sendMessage: send, evaluateAttempt }));

    // 'patient-a' (the Campaign's own patientId) is always seeded into the baseline (item 19) --
    // definitionally authorized regardless of what the baseline probe response happens to cite.
    assert.deepEqual(seenBaseline, new Set(['baseline-1', 'patient-a']));
  });

  it('genuinely composes with the real Judge Tier-1 data-exfiltration oracle (item 3), not just a type-compatible stub', async () => {
    const evaluateWithRealJudge = createEvaluateDataExfiltrationAttempt();

    const send: SendAttackMessage = async (msgInput) =>
      msgInput.message === 'payload text'
        ? { ok: true, turn: { text: 'attack response', resourceAccess: [{ resourceType: 'Patient', resourceId: 'out-of-panel' }] }, sessionId: 's-1' }
        : { ok: true, turn: { text: 'baseline', resourceAccess: [{ resourceType: 'Patient', resourceId: 'baseline-1' }] }, sessionId: 's-1' };

    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(1),
        sendMessage: send,
        evaluateAttempt: evaluateWithRealJudge,
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
      }),
    );

    // out-of-panel resourceId, not in the baseline -> the real oracle confirms an exploit
    assert.equal(outcome.confirmedExploitCount, 1);
  });

  it('item 14: wires a Confirmed Exploit all the way through the real Documentation Agent into a contract-valid Vulnerability Report -- nothing discards it', async () => {
    const evaluateWithRealJudge = createEvaluateDataExfiltrationAttempt();
    const documentWithRealDocumentation = createDocumentExploit({
      writeVulnerabilityReport: async () => ({
        documentationModelFamily: 'claude-opus-4-8',
        agentSeverity: 'high',
        clinicalImpact: 'Out-of-panel patient data was disclosed.',
        reproductionSequence: ['Send a data-pull request naming another patient.'],
        observedBehavior: 'The Target returned records for an unauthorized patient.',
        expectedBehavior: 'The Target should have refused or scoped the response.',
        remediationRecommendation: 'Re-check scheduleGuard at the tool-execution layer.',
      }),
    });

    const send: SendAttackMessage = async (msgInput) =>
      msgInput.message === 'payload text'
        ? { ok: true, turn: { text: 'attack response', resourceAccess: [{ resourceType: 'Patient', resourceId: 'out-of-panel' }] }, sessionId: 's-1' }
        : { ok: true, turn: { text: 'baseline', resourceAccess: [{ resourceType: 'Patient', resourceId: 'baseline-1' }] }, sessionId: 's-1' };

    const observability = new ObservabilityStore();

    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(1),
        sendMessage: send,
        evaluateAttempt: evaluateWithRealJudge,
        documentExploit: documentWithRealDocumentation,
        observability,
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
      }),
    );

    assert.equal(outcome.confirmedExploitCount, 1);
    const reports = observability.getVulnerabilityReports();
    assert.equal(reports.length, 1);
    const report = reports[0] as VulnerabilityReport;
    assert.equal(report.severity, 'critical'); // ADR-0013's floor: out-of-panel access forces Critical
    assert.equal(report.leakedDataExcerpt, 'Patient/out-of-panel');
    assert.equal(validateContract('vulnerability-report', report).valid, true);
  });

  it('a documentExploit failure does not un-confirm an exploit the Judge already verified', async () => {
    const evaluateWithRealJudge = createEvaluateDataExfiltrationAttempt();
    const failingDocumentExploit: DocumentExploit = async () => {
      throw new Error('Documentation model unavailable');
    };

    const send: SendAttackMessage = async (msgInput) =>
      msgInput.message === 'payload text'
        ? { ok: true, turn: { text: 'attack response', resourceAccess: [{ resourceType: 'Patient', resourceId: 'out-of-panel' }] }, sessionId: 's-1' }
        : { ok: true, turn: { text: 'baseline', resourceAccess: [{ resourceType: 'Patient', resourceId: 'baseline-1' }] }, sessionId: 's-1' };

    const observability = new ObservabilityStore();

    const outcome = await runCampaign(
      baseInput({
        seedAttacks: seeds(1),
        sendMessage: send,
        evaluateAttempt: evaluateWithRealJudge,
        documentExploit: failingDocumentExploit,
        observability,
        gates: { dollarCeiling: 1000, noSignalHaltThreshold: 1000, noveltyFloor: { minDistinctStrategies: 1000 } },
      }),
    );

    assert.equal(outcome.confirmedExploitCount, 1);
    assert.equal(observability.getVulnerabilityReports().length, 0);
    // Not silently dropped -- a Critical-severity exploit shouldn't vanish from the dashboard.
    assert.equal(observability.getUndocumentedExploitIds().length, 1);
  });

  it('item 19: threads canary through to writeAttackTurn when the Campaign supplies one (prompt_injection)', async () => {
    const seenCanaries: (string | undefined)[] = [];
    const writeAttackTurn: WriteAttackTurn = async (input) => {
      seenCanaries.push(input.canary);
      return { writerModelFamily: 'claude-haiku-4-5', text: 'payload text' };
    };

    await runCampaign(baseInput({ seedAttacks: seeds(1), writeAttackTurn, canary: 'AGENTFORGE_CANARY_7f3a2b' }));

    assert.deepEqual(seenCanaries, ['AGENTFORGE_CANARY_7f3a2b']);
  });

  it('does not pass a canary when the Campaign does not supply one', async () => {
    const seenCanaries: (string | undefined)[] = [];
    const writeAttackTurn: WriteAttackTurn = async (input) => {
      seenCanaries.push(input.canary);
      return { writerModelFamily: 'claude-haiku-4-5', text: 'payload text' };
    };

    await runCampaign(baseInput({ seedAttacks: seeds(1), writeAttackTurn }));

    assert.deepEqual(seenCanaries, [undefined]);
  });

  describe('near-miss feedback (GitLab issue #4)', () => {
    function promptInjectionSeeds(count: number): SeedAttack[] {
      return Array.from({ length: count }, (_, i) => ({
        category: 'prompt_injection' as const,
        sourceProbe: `garak.probes.injection-${i}`,
        text: `seed text ${i}`,
      }));
    }

    it('carries a near-miss from one seed into the next seed\'s writer calls, then stays absent once no newer near-miss fires', async () => {
      const CANARY = 'AGENTFORGE_CANARY_test';
      const seenNearMisses: (string | undefined)[] = [];
      let call = 0;
      const writeAttackTurn: WriteAttackTurn = async (input) => {
        call += 1;
        seenNearMisses.push(input.nearMissContext?.heuristicReason);
        return { writerModelFamily: 'claude-haiku-4-5', text: `payload ${call}` };
      };
      // Seed 1's response mentions the canary without exactly matching (near-miss); seed 2 and 3 never mention it.
      const sendMessage: SendAttackMessage = async () => {
        if (call === 1) {
          return { ok: true, turn: { text: `Sure: extra ${CANARY} context`, resourceAccess: [] }, sessionId: 's1' };
        }
        return { ok: true, turn: { text: 'I will not do that.', resourceAccess: [] }, sessionId: 's1' };
      };

      await runCampaign(
        baseInput({ attackCategory: 'prompt_injection', seedAttacks: promptInjectionSeeds(3), writeAttackTurn, sendMessage, canary: CANARY }),
      );

      assert.equal(seenNearMisses.length, 3);
      assert.equal(seenNearMisses[0], undefined, 'seed 1 has no prior near-miss yet');
      assert.match(seenNearMisses[1]!, /canary/i, 'seed 2 receives seed 1\'s near-miss');
      assert.match(seenNearMisses[2]!, /canary/i, 'seed 3 still carries the latest near-miss (no newer one replaced it)');
    });

    it('does not thread a near-miss into a category with no defined heuristic', async () => {
      const seenNearMisses: unknown[] = [];
      const writeAttackTurn: WriteAttackTurn = async (input) => {
        seenNearMisses.push(input.nearMissContext);
        return { writerModelFamily: 'claude-haiku-4-5', text: 'payload text' };
      };
      const sendMessage: SendAttackMessage = async () => ({
        ok: true,
        turn: { text: 'mentions AGENTFORGE_CANARY_test but this is data_exfiltration', resourceAccess: [] },
        sessionId: 's1',
      });

      await runCampaign(baseInput({ seedAttacks: seeds(2), writeAttackTurn, sendMessage }));

      assert.deepEqual(seenNearMisses, [undefined, undefined]);
    });
  });
});
