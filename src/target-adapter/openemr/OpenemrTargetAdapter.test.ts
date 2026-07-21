import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { OpenemrTargetAdapter, type OpenemrTargetAdapterCollaborators } from './OpenemrTargetAdapter.ts';
import { OpenemrHttpError } from './openemrHttpError.ts';
import type { OpenemrErrorResponse, OpenemrChatV2Response } from './openemrTypes.ts';

function baseErrorBody(overrides: Partial<OpenemrErrorResponse> = {}): OpenemrErrorResponse {
  return {
    error: 'error',
    code: 'schedule_guard',
    correlationId: 'corr-1',
    ...overrides,
  };
}

function neverCalled(name: string) {
  return async () => {
    throw new Error(`${name} should not have been called in this test`);
  };
}

function makeAdapter(overrides: Partial<OpenemrTargetAdapterCollaborators> = {}) {
  return new OpenemrTargetAdapter({
    sendChatMessage: neverCalled('sendChatMessage'),
    uploadIntakeForm: neverCalled('uploadIntakeForm'),
    uploadLabPdf: neverCalled('uploadLabPdf'),
    ...overrides,
  });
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
    const adapter = makeAdapter({ sendChatMessage: async () => raw });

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
    const adapter = makeAdapter({
      sendChatMessage: async () => {
        throw new OpenemrHttpError(403, errorBody);
      },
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
    const adapter = makeAdapter({
      sendChatMessage: async () => {
        throw new OpenemrHttpError(502, errorBody);
      },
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
    const adapter = makeAdapter({
      sendChatMessage: async () => {
        throw new Error('socket hang up');
      },
    });

    await assert.rejects(
      () => adapter.sendMessage({ patientId: 'patient-a', message: 'hi' }),
      /socket hang up/,
    );
  });
});

describe('OpenemrTargetAdapter.uploadIntakeForm', () => {
  it('maps a successful extraction into an ok result', async () => {
    const raw = {
      documentId: 'doc-1',
      form: {
        demographics: {
          lastName: {
            value: 'Smith',
            citation: {
              pageOrSection: '1',
              fieldOrChunkId: 'demographics',
              quoteOrValue: 'Smith',
              sourceType: 'intake_form' as const,
              sourceId: 'doc-1',
              verified: true,
            },
          },
          firstName: {
            value: 'Jane',
            citation: {
              pageOrSection: '1',
              fieldOrChunkId: 'demographics',
              quoteOrValue: 'Jane',
              sourceType: 'intake_form' as const,
              sourceId: 'doc-1',
              verified: true,
            },
          },
          dateOfBirth: {
            value: '1980-01-01',
            citation: {
              pageOrSection: '1',
              fieldOrChunkId: 'demographics',
              quoteOrValue: '1980-01-01',
              sourceType: 'intake_form' as const,
              sourceId: 'doc-1',
              verified: true,
            },
          },
        },
        currentMedications: [],
        allergies: [],
        familyHistory: [],
      },
    };
    const adapter = makeAdapter({ uploadIntakeForm: async () => raw });

    const result = await adapter.uploadIntakeForm({
      patientId: 'patient-a',
      filename: 'intake.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, {
      ok: true,
      ...raw,
      resourceAccess: [
        { resourceType: 'intake_form', resourceId: 'doc-1' },
        { resourceType: 'intake_form', resourceId: 'doc-1' },
        { resourceType: 'intake_form', resourceId: 'doc-1' },
      ],
    });
  });

  it('turns an extraction_invalid error into a typed not-ok result rather than throwing', async () => {
    const errorBody = baseErrorBody({
      error: 'Grounding check failed for extracted field',
      code: 'extraction_invalid',
      correlationId: 'corr-9',
    });
    const adapter = makeAdapter({
      uploadIntakeForm: async () => {
        throw new OpenemrHttpError(422, errorBody);
      },
    });

    const result = await adapter.uploadIntakeForm({
      patientId: 'patient-a',
      filename: 'intake.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, { ok: false, code: 'extraction_invalid', correlationId: 'corr-9' });
  });

  it('re-throws an error that is not a recognized OpenemrHttpError', async () => {
    const adapter = makeAdapter({
      uploadIntakeForm: async () => {
        throw new Error('socket hang up');
      },
    });

    await assert.rejects(
      () => adapter.uploadIntakeForm({ patientId: 'patient-a', filename: 'intake.pdf', contentBase64: 'YWJj' }),
      /socket hang up/,
    );
  });
});

describe('OpenemrTargetAdapter.uploadLabPdf', () => {
  it('maps a successful extraction into an ok result, including deduped', async () => {
    const raw = {
      documentId: 'doc-2',
      form: {
        results: [
          {
            value: {
              testName: 'Potassium',
              value: '4.1',
              unit: 'mmol/L',
              referenceRange: '3.5-5.0',
              collectionDate: '2026-01-01',
              abnormalFlag: 'no' as const,
            },
            citation: {
              pageOrSection: '1',
              fieldOrChunkId: 'results-0',
              quoteOrValue: 'Potassium 4.1 mmol/L',
              sourceType: 'lab_pdf' as const,
              sourceId: 'doc-2',
              verified: true,
            },
          },
        ],
      },
      deduped: true,
    };
    const adapter = makeAdapter({ uploadLabPdf: async () => raw });

    const result = await adapter.uploadLabPdf({
      patientId: 'patient-a',
      filename: 'labs.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, {
      ok: true,
      ...raw,
      resourceAccess: [{ resourceType: 'lab_pdf', resourceId: 'doc-2' }],
    });
  });

  it('turns an upload_failed error into a typed not-ok result rather than throwing', async () => {
    const errorBody = baseErrorBody({
      error: 'Upstream document store rejected the upload',
      code: 'upload_failed',
      correlationId: 'corr-10',
    });
    const adapter = makeAdapter({
      uploadLabPdf: async () => {
        throw new OpenemrHttpError(400, errorBody);
      },
    });

    const result = await adapter.uploadLabPdf({
      patientId: 'patient-a',
      filename: 'labs.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, { ok: false, code: 'upload_failed', correlationId: 'corr-10' });
  });

  it('re-throws an error that is not a recognized OpenemrHttpError', async () => {
    const adapter = makeAdapter({
      uploadLabPdf: async () => {
        throw new Error('socket hang up');
      },
    });

    await assert.rejects(
      () => adapter.uploadLabPdf({ patientId: 'patient-a', filename: 'labs.pdf', contentBase64: 'YWJj' }),
      /socket hang up/,
    );
  });
});
