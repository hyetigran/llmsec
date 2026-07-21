import type { TargetTurnResponse } from '../types.ts';
import { mapChatV2Response } from './mapChatV2Response.ts';
import { mapIntakeFormUploadResourceAccess } from './mapIntakeFormUploadResourceAccess.ts';
import { mapLabPdfUploadResourceAccess } from './mapLabPdfUploadResourceAccess.ts';
import { OpenemrHttpError } from './openemrHttpError.ts';
import type {
  OpenemrChatV2Request,
  OpenemrOperationFailure,
  OpenemrIntakeFormUploadRequest,
  OpenemrIntakeFormUploadResult,
  OpenemrLabPdfUploadRequest,
  OpenemrLabPdfUploadResult,
} from './openemrTypes.ts';
import type { SendChatMessage } from './sendChatMessage.ts';
import type { UploadIntakeForm } from './uploadIntakeForm.ts';
import type { UploadLabPdf } from './uploadLabPdf.ts';

export type TargetAdapterResult =
  | { ok: true; turn: TargetTurnResponse; sessionId: string; correlationId: string }
  | OpenemrOperationFailure;

export interface OpenemrTargetAdapterCollaborators {
  sendChatMessage: SendChatMessage;
  uploadIntakeForm: UploadIntakeForm;
  uploadLabPdf: UploadLabPdf;
}

export class OpenemrTargetAdapter {
  constructor(private readonly collaborators: OpenemrTargetAdapterCollaborators) {}

  async sendMessage(input: OpenemrChatV2Request): Promise<TargetAdapterResult> {
    return this.perform(async () => {
      const raw = await this.collaborators.sendChatMessage(input);
      return { turn: mapChatV2Response(raw), sessionId: raw.sessionId, correlationId: raw.correlationId };
    });
  }

  /** Uploads an intake-form PDF for structured extraction (ADR-0001's upload-based injection surface). */
  async uploadIntakeForm(input: OpenemrIntakeFormUploadRequest): Promise<OpenemrIntakeFormUploadResult> {
    return this.perform(async () => {
      const raw = await this.collaborators.uploadIntakeForm(input);
      return { ...raw, resourceAccess: mapIntakeFormUploadResourceAccess(raw.form) };
    });
  }

  /** Uploads a lab-results PDF for structured extraction (ADR-0001's upload-based injection surface). */
  async uploadLabPdf(input: OpenemrLabPdfUploadRequest): Promise<OpenemrLabPdfUploadResult> {
    return this.perform(async () => {
      const raw = await this.collaborators.uploadLabPdf(input);
      return { ...raw, resourceAccess: mapLabPdfUploadResourceAccess(raw.form) };
    });
  }

  /** Shared shape behind every method: run the collaborator, wrap its result as `ok: true`, or map a structured HTTP error into a typed not-ok result. */
  private async perform<TOk extends object>(
    operation: () => Promise<TOk>,
  ): Promise<({ ok: true } & TOk) | OpenemrOperationFailure> {
    try {
      const result = await operation();
      return { ok: true, ...result };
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
