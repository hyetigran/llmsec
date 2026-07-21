import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createSendChatMessage } from './createSendChatMessage.ts';
import { OpenemrHttpError } from './OpenemrTargetAdapter.ts';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('createSendChatMessage', () => {
  it('POSTs to {baseUrl}/copilot/v2/chat with the request body and returns the parsed JSON on 200', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const raw = {
      answer: 'ok',
      citations: [],
      correlationId: 'corr-1',
      verificationStatus: 'pass',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };
    const fetchStub = async (url: string | URL, init?: RequestInit) => {
      calls.push({ url: String(url), init: init ?? {} });
      return jsonResponse(200, raw);
    };

    const sendChatMessage = createSendChatMessage({
      baseUrl: 'http://localhost:3000',
      fetchImpl: fetchStub,
    });
    const result = await sendChatMessage({ patientId: 'patient-a', message: 'hi' });

    assert.deepEqual(result, raw);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.url, 'http://localhost:3000/copilot/v2/chat');
    assert.equal(calls[0]?.init.method, 'POST');
    assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), { patientId: 'patient-a', message: 'hi' });
  });

  it('throws OpenemrHttpError with the parsed structured body on a 403', async () => {
    const errorBody = {
      error: "Patient is not on today's schedule or authorized panel",
      code: 'schedule_guard',
      correlationId: 'corr-5',
    };
    const fetchStub = async () => jsonResponse(403, errorBody);

    const sendChatMessage = createSendChatMessage({ baseUrl: 'http://localhost:3000', fetchImpl: fetchStub });

    await assert.rejects(
      () => sendChatMessage({ patientId: 'patient-out-of-panel', message: 'hi' }),
      (err: unknown) => {
        assert.ok(err instanceof OpenemrHttpError);
        assert.equal(err.status, 403);
        assert.deepEqual(err.body, errorBody);
        return true;
      },
    );
  });

  it('normalizes a 500 response with no code field to code: internal_error', async () => {
    const fetchStub = async () => jsonResponse(500, { error: 'boom', correlationId: 'corr-6' });

    const sendChatMessage = createSendChatMessage({ baseUrl: 'http://localhost:3000', fetchImpl: fetchStub });

    await assert.rejects(
      () => sendChatMessage({ patientId: 'patient-a', message: 'hi' }),
      (err: unknown) => {
        assert.ok(err instanceof OpenemrHttpError);
        assert.equal(err.status, 500);
        assert.equal(err.body.code, 'internal_error');
        return true;
      },
    );
  });
});
