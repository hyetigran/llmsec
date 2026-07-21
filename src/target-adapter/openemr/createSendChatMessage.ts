import { OpenemrHttpError, type SendChatMessage } from './OpenemrTargetAdapter.ts';
import type { OpenemrChatErrorResponse } from './openemrTypes.ts';

export type FetchImpl = (url: string | URL, init?: RequestInit) => Promise<Response>;

export interface CreateSendChatMessageOptions {
  baseUrl: string;
  fetchImpl?: FetchImpl;
}

export function createSendChatMessage(options: CreateSendChatMessageOptions): SendChatMessage {
  const fetchImpl = options.fetchImpl ?? fetch;

  return async (request) => {
    const response = await fetchImpl(`${options.baseUrl}/copilot/v2/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(request),
    });

    const body: unknown = await response.json();

    if (!response.ok) {
      throw new OpenemrHttpError(response.status, normalizeErrorBody(body));
    }

    return body as Awaited<ReturnType<SendChatMessage>>;
  };
}

function normalizeErrorBody(body: unknown): OpenemrChatErrorResponse {
  const parsed = body as Partial<OpenemrChatErrorResponse>;
  return {
    error: parsed.error ?? 'Unknown error',
    code: parsed.code ?? 'internal_error',
    correlationId: parsed.correlationId ?? 'unknown',
    ...(parsed.detail !== undefined ? { detail: parsed.detail } : {}),
  };
}
