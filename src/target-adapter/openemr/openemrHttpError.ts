import type { OpenemrErrorResponse } from './openemrTypes.ts';

/** Thrown by any OpenEMR HTTP collaborator for a known, structured (non-500) HTTP error. */
export class OpenemrHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: OpenemrErrorResponse,
  ) {
    super(body.error);
    this.name = 'OpenemrHttpError';
  }
}
