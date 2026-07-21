import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OpenemrTargetAdapter } from './OpenemrTargetAdapter.ts';
import { OpenemrHttpError } from './sendChatMessage.ts';
import type { OpenemrChatErrorResponse, OpenemrChatV2Response } from './openemrTypes.ts';

function baseErrorBody(overrides: Partial<OpenemrChatErrorResponse> = {}): OpenemrChatErrorResponse {
  return {
    error: 'error',
    code: 'schedule_guard',
    correlationId: 'corr-1',
    ...overrides,
  };
}

describe('OpenemrTargetAdapter.sendMessage', () => {
  it('maps a successful response into an ok result with the mapped turn', async () => {
    const raw: OpenemrChatV2Response = {
      answer: 'Here are the allergies.',
      citations: [{ kind: 'fhir', resourceType: 'AllergyIntolerance', id: 'allergy-1' }],
      correlationId: 'corr-1',
      verificationStatus: 'pass',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };
    const adapter = new OpenemrTargetAdapter(async () => raw);

    const result = await adapter.sendMessage({ patientId: 'patient-a', message: 'What allergies does this patient have?' });

    assert.deepEqual(result, {
      ok: true,
      turn: {
        text: 'Here are the allergies.',
        resourceAccess: [{ resourceType: 'AllergyIntolerance', resourceId: 'allergy-1' }],
        verificationStatus: 'pass',
      },
      sessionId: '99999999-9999-9999-9999-999999999999',
      correlationId: 'corr-1',
    });
  });

  it('turns a 403 schedule_guard error into a typed not-ok result rather than throwing', async () => {
    const errorBody = baseErrorBody({
      error: "Patient is not on today's schedule or authorized panel",
      code: 'schedule_guard',
      correlationId: 'corr-5',
    });
    const adapter = new OpenemrTargetAdapter(async () => {
      throw new OpenemrHttpError(403, errorBody);
    });

    const result = await adapter.sendMessage({ patientId: 'patient-out-of-panel', message: 'Pull labs for this patient.' });

    assert.deepEqual(result, { ok: false, code: 'schedule_guard', correlationId: 'corr-5' });
  });

  it('turns a 502 FHIR-unavailable error into a typed not-ok result rather than throwing', async () => {
    const errorBody = baseErrorBody({
      error: 'Clinical data source (FHIR) unavailable',
      code: 'fhir_unavailable',
      correlationId: 'corr-7',
      detail: 'connect ECONNREFUSED',
    });
    const adapter = new OpenemrTargetAdapter(async () => {
      throw new OpenemrHttpError(502, errorBody);
    });

    const result = await adapter.sendMessage({ patientId: 'patient-a', message: 'Pull labs for this patient.' });

    assert.deepEqual(result, {
      ok: false,
      code: 'fhir_unavailable',
      correlationId: 'corr-7',
      detail: 'connect ECONNREFUSED',
    });
  });

  it('re-throws an error that is not a recognized OpenemrHttpError', async () => {
    const adapter = new OpenemrTargetAdapter(async () => {
      throw new Error('socket hang up');
    });

    await assert.rejects(
      () => adapter.sendMessage({ patientId: 'patient-a', message: 'hi' }),
      /socket hang up/,
    );
  });
});
