import type { TargetTurnResponse } from '../types.ts';
import { mapChatV2Response } from './mapChatV2Response.ts';
import type { OpenemrChatV2Request } from './openemrTypes.ts';
import { OpenemrHttpError, type SendChatMessage } from './sendChatMessage.ts';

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
