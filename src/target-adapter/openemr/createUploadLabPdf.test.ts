import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createUploadLabPdf } from './createUploadLabPdf.ts';
import { OpenemrHttpError } from './openemrHttpError.ts';
import type { FetchImpl } from './postJson.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function makeUploadLabPdf(fetchStub: FetchImpl) {
  return createUploadLabPdf({ baseUrl: 'http://localhost:3000', fetchImpl: fetchStub });
}

describe('createUploadLabPdf', () => {
  it('POSTs to {baseUrl}/copilot/documents/lab-pdf with the request body and returns the parsed JSON on 200', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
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
              abnormalFlag: 'no',
            },
            citation: {
              pageOrSection: '1',
              fieldOrChunkId: 'results-0',
              quoteOrValue: 'Potassium 4.1 mmol/L',
              sourceType: 'lab_pdf',
              sourceId: 'doc-2',
              verified: true,
            },
          },
        ],
      },
      deduped: false,
    };
    const fetchStub = async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return jsonResponse(200, raw);
    };

    const uploadLabPdf = makeUploadLabPdf(fetchStub);
    const result = await uploadLabPdf({
      patientId: 'patient-a',
      filename: 'labs.pdf',
      contentBase64: 'YWJj',
    });

    assert.deepEqual(result, raw);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, 'http://localhost:3000/copilot/documents/lab-pdf');
    assert.equal(calls[0]?.init.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
      patientId: 'patient-a',
      filename: 'labs.pdf',
      contentBase64: 'YWJj',
    });
  });

  it('throws OpenemrHttpError with the parsed structured body on a 400 upload_failed', async () => {
    const errorBody = {
      error: 'Upstream document store rejected the upload',
      code: 'upload_failed',
      correlationId: 'corr-10',
    };
    const fetchStub = async () => jsonResponse(400, errorBody);

    const uploadLabPdf = makeUploadLabPdf(fetchStub);

    await assert.rejects(
      () => uploadLabPdf({ patientId: 'patient-a', filename: 'labs.pdf', contentBase64: 'YWJj' }),
      (err: unknown) => {
        assert.ok(err instanceof OpenemrHttpError);
        assert.equal(err.status, 400);
        assert.deepEqual(err.body, errorBody);
        return true;
      },
    );
  });
});
