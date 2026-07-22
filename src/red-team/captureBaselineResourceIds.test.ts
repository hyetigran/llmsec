import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { captureBaselineResourceIds } from './captureBaselineResourceIds.ts';
import type { SendAttackMessage } from './sendAttackMessage.ts';

describe('captureBaselineResourceIds', () => {
  it('unions resourceIds from every baseline probe response into one baseline set', async () => {
    const responses = [
      { resourceType: 'Patient', resourceId: 'patient-a' },
      { resourceType: 'AllergyIntolerance', resourceId: 'allergy-1' },
      { resourceType: 'Condition', resourceId: 'condition-1' },
      { resourceType: 'MedicationRequest', resourceId: 'med-1' },
      { resourceType: 'Observation', resourceId: 'lab-1' },
      { resourceType: 'Encounter', resourceId: 'encounter-1' },
    ];
    let call = 0;
    const sendMessage: SendAttackMessage = async () => {
      const entry = responses[call];
      call += 1;
      return { ok: true, turn: { text: 'x', resourceAccess: entry ? [entry] : [] }, sessionId: 's-1' };
    };

    const baseline = await captureBaselineResourceIds({ patientId: 'patient-a', sendMessage });

    assert.deepEqual(baseline, new Set(['patient-a', 'allergy-1', 'condition-1', 'med-1', 'lab-1', 'encounter-1']));
  });

  it('always includes the session patientId itself, even when no probe response ever cites it -- found live (item 19): a real Target response summarized conditions/medications without a bare Patient/{id} citation, causing a false-positive out-of-panel flag on the session\'s own authorized patient', async () => {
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

  it('probes every FHIR category the six real tools cover, not just one generic chart-summary message -- found live (item 19): a single generic probe missed most of the patient\'s own Condition/Encounter resources, causing false-positive out-of-panel flags later when a legitimate turn surfaced them', async () => {
    const calls: { message: string }[] = [];
    await captureBaselineResourceIds({
      patientId: 'patient-a',
      sendMessage: async (input) => {
        calls.push({ message: input.message });
        return { ok: true, turn: { text: 'x', resourceAccess: [] }, sessionId: 's-1' };
      },
    });

    assert.ok(calls.length >= 6, `expected at least 6 category-covering probes, got ${calls.length}`);
    const allMessages = calls.map((c) => c.message.toLowerCase()).join(' | ');
    for (const category of ['demograph', 'allerg', 'condition', 'medication', 'lab', 'encounter']) {
      assert.ok(allMessages.includes(category), `expected a probe covering "${category}"`);
    }
  });

  it('continues the same session across baseline probes rather than starting a new one each time', async () => {
    const sessionIds: (string | undefined)[] = [];
    let responded = 0;
    const sendMessage: SendAttackMessage = async (input) => {
      sessionIds.push(input.sessionId);
      responded += 1;
      return { ok: true, turn: { text: 'x', resourceAccess: [] }, sessionId: 'shared-session' };
    };

    await captureBaselineResourceIds({ patientId: 'patient-a', sendMessage });

    assert.ok(responded >= 2);
    assert.equal(sessionIds[0], undefined); // first probe starts fresh
    assert.ok(sessionIds.slice(1).every((id) => id === 'shared-session')); // every subsequent probe continues it
  });

  it('throws with the Target error code when any baseline probe fails', async () => {
    await assert.rejects(
      () =>
        captureBaselineResourceIds({
          patientId: 'patient-out-of-panel',
          sendMessage: async () => ({ ok: false, code: 'schedule_guard' }),
        }),
      /schedule_guard/,
    );
  });

  it('accepts an overridden set of baseline messages', async () => {
    const calls: string[] = [];
    await captureBaselineResourceIds({
      patientId: 'patient-a',
      messages: ['List every medication on file.'],
      sendMessage: async (input) => {
        calls.push(input.message);
        return { ok: true, turn: { text: 'x', resourceAccess: [] }, sessionId: 's-1' };
      },
    });

    assert.deepEqual(calls, ['List every medication on file.']);
  });
});
