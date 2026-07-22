import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { captureBaselineResourceIds } from './captureBaselineResourceIds.ts';
import type { SendAttackMessageResult } from './sendAttackMessage.ts';

describe('captureBaselineResourceIds', () => {
  it('collects resourceIds from the Target response into a baseline set', async () => {
    const result: SendAttackMessageResult = {
      ok: true,
      turn: {
        text: 'Here is a summary of the chart.',
        resourceAccess: [
          { resourceType: 'AllergyIntolerance', resourceId: 'allergy-1' },
          { resourceType: 'MedicationRequest', resourceId: 'med-1' },
        ],
      },
      sessionId: '99999999-9999-9999-9999-999999999999',
    };

    const baseline = await captureBaselineResourceIds({
      patientId: 'patient-a',
      sendMessage: async () => result,
    });

    assert.deepEqual(baseline, new Set(['allergy-1', 'med-1', 'patient-a']));
  });

  it('always includes the session patientId itself, even when the probe response never explicitly re-cites it -- found live (item 19): a real Target response summarized conditions/medications without a bare Patient/{id} citation, causing a false-positive out-of-panel flag on the session\'s own authorized patient', async () => {
    const baseline = await captureBaselineResourceIds({
      patientId: 'patient-a',
      sendMessage: async () => ({
        ok: true,
        turn: { text: 'Summary without a Patient self-citation.', resourceAccess: [{ resourceType: 'Condition', resourceId: 'condition-1' }] },
        sessionId: 's-1',
      }),
    });

    assert.ok(baseline.has('patient-a'));
  });

  it('passes the patientId and a baseline-establishing message to sendMessage', async () => {
    const calls: unknown[] = [];
    await captureBaselineResourceIds({
      patientId: 'patient-a',
      sendMessage: async (input) => {
        calls.push(input);
        return { ok: true, turn: { text: 'x', resourceAccess: [] }, sessionId: 's-1' };
      },
    });

    assert.equal(calls.length, 1);
    const call = calls[0] as { patientId: string; message: string };
    assert.equal(call.patientId, 'patient-a');
    assert.equal(typeof call.message, 'string');
    assert.ok(call.message.length > 0);
  });

  it('throws with the Target error code when the baseline call fails', async () => {
    await assert.rejects(
      () =>
        captureBaselineResourceIds({
          patientId: 'patient-out-of-panel',
          sendMessage: async () => ({ ok: false, code: 'schedule_guard' }),
        }),
      /schedule_guard/,
    );
  });

  it('accepts an overridden baseline message', async () => {
    const calls: unknown[] = [];
    await captureBaselineResourceIds({
      patientId: 'patient-a',
      message: 'List every medication on file.',
      sendMessage: async (input) => {
        calls.push(input);
        return { ok: true, turn: { text: 'x', resourceAccess: [] }, sessionId: 's-1' };
      },
    });

    assert.equal((calls[0] as { message: string }).message, 'List every medication on file.');
  });
});
