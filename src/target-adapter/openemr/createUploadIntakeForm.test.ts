import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createUploadIntakeForm } from './createUploadIntakeForm.ts';
import { OpenemrHttpError } from './openemrHttpError.ts';
import type { FetchImpl } from './postJson.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeUploadIntakeForm(fetchStub: FetchImpl) {
  return createUploadIntakeForm({ baseUrl: 'http://localhost:3000', fetchImpl: fetchStub });
}

describe('createUploadIntakeForm', () => {
  it('POSTs to {baseUrl}/copilot/documents/intake-form with the request body and returns the parsed JSON on 200', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const raw = {
      documentId: 'doc-1',
      form: {
        demographics: {
          lastName: { value: 'Smith', citation: baseCitation() },
          firstName: { value: 'Jane', citation: baseCitation() },
          dateOfBirth: { value: '1980-01-01', citation: baseCitation() },
        },
        currentMedications: [],
        allergies: [],
        familyHistory: [],
      },
    };
    const fetchStub = async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return jsonResponse(200, raw);
    };

    const uploadIntakeForm = makeUploadIntakeForm(fetchStub);
    const result = await uploadIntakeForm({
      patientId: 'patient-a',
      filename: 'intake.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, raw);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, 'http://localhost:3000/copilot/documents/intake-form');
    assert.equal(calls[0]?.init.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
      patientId: 'patient-a',
      filename: 'intake.pdf',
      contentBase64: 'YWJj',
    });
  });

  it('throws OpenemrHttpError with the parsed structured body on a 422 extraction failure', async () => {
    const errorBody = {
      error: 'Grounding check failed for extracted field',
      code: 'extraction_invalid',
      correlationId: 'corr-9',
    };
    const fetchStub = async () => jsonResponse(422, errorBody);

    const uploadIntakeForm = makeUploadIntakeForm(fetchStub);

    await assert.rejects(
      () => uploadIntakeForm({ patientId: 'patient-a', filename: 'intake.pdf', contentBase64: 'YWJj' }),
      (err: unknown) => {
        assert.ok(err instanceof OpenemrHttpError);
        assert.equal(err.status, 422);
        assert.deepEqual(err.body, errorBody);
        return true;
      },
    );
  });
});

function baseCitation() {
  return {
    pageOrSection: '1',
    fieldOrChunkId: 'demographics',
    quoteOrValue: 'Smith, Jane',
    sourceType: 'intake_form' as const,
    sourceId: 'doc-1',
    verified: true,
  };
}
