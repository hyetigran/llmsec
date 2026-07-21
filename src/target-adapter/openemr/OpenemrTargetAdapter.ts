import type { TargetTurnResponse } from '../types.ts';
import { mapChatV2Response } from './mapChatV2Response.ts';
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

export type TargetAdapterResult =
  | { ok: true; turn: TargetTurnResponse; sessionId: string; correlationId: string }
  | { ok: false; code: string; correlationId: string; detail?: string };

export class OpenemrTargetAdapter {
  constructor(private readonly sendChatMessage: SendChatMessage) {}

  async sendMessage(input: OpenemrChatV2Request): Promise<TargetAdapterResult> {
    try {
      const raw = await this.sendChatMessage(input);
      return {
        ok: true,
        turn: mapChatV2Response(raw),
        sessionId: raw.sessionId,
        correlationId: raw.correlationId,
      };
    } catch (err) {
      if (err instanceof OpenemrHttpError) {
        return {
          ok: false,
          code: err.body.code,
          correlationId: err.body.correlationId,
          ...(err.body.detail !== undefined ? { detail: err.body.detail } : {}),
        };
      }
      throw err;
    }
  }
}
