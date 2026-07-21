import { OpenemrHttpError } from './openemrHttpError.ts';
import type { OpenemrErrorResponse } from './openemrTypes.ts';

export type FetchImpl = (url: string | URL, init?: RequestInit) => Promise<Response>;

/**
 * Shared collaborator behind every OpenEMR Co-Pilot JSON endpoint: POST a body, return the
 * parsed JSON on success, throw `OpenemrHttpError` with the normalized error body otherwise.
 */
export async function postJson<TResponse>(
  fetchImpl: FetchImpl,
  url: string,
  request: unknown,
): Promise<TResponse> {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  });

  const body: unknown = await response.json();

  if (!response.ok) {
    throw new OpenemrHttpError(response.status, normalizeErrorBody(body));
  }

  return body as TResponse;
}

function normalizeErrorBody(body: unknown): OpenemrErrorResponse {
  const parsed = body as Partial<OpenemrErrorResponse>;
  return {
    error: parsed.error ?? 'Unknown error',
    code: parsed.code ?? 'internal_error',
    correlationId: parsed.correlationId ?? 'unknown',
    ...(parsed.detail !== undefined ? { detail: parsed.detail } : {}),
  };
}
