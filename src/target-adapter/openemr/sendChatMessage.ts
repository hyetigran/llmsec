import type {
  OpenemrChatErrorResponse,
  OpenemrChatV2Request,
  OpenemrChatV2Response,
} from './openemrTypes.ts';

/** Thrown by a `SendChatMessage` collaborator for a known, structured (non-500) HTTP error. */
export class OpenemrHttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: OpenemrChatErrorResponse,
  ) {
    super(body.error);
    this.name = 'OpenemrHttpError';
  }
}

export type SendChatMessage = (request: OpenemrChatV2Request) => Promise<OpenemrChatV2Response>;
