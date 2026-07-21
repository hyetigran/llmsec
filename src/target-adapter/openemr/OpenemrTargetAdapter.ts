import type { TargetTurnResponse } from '../types.ts';
import { mapChatV2Response } from './mapChatV2Response.ts';
import { mapIntakeFormUploadResourceAccess } from './mapIntakeFormUploadResourceAccess.ts';
import { mapLabPdfUploadResourceAccess } from './mapLabPdfUploadResourceAccess.ts';
import { OpenemrHttpError } from './openemrHttpError.ts';
import type {
  OpenemrChatV2Request,
  OpenemrDocumentUploadFailure,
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
  | OpenemrDocumentUploadFailure;

export interface OpenemrTargetAdapterCollaborators {
  sendChatMessage: SendChatMessage;
  uploadIntakeForm: UploadIntakeForm;
  uploadLabPdf: UploadLabPdf;
}

export class OpenemrTargetAdapter {
  constructor(private readonly collaborators: OpenemrTargetAdapterCollaborators) {}

  async sendMessage(input: OpenemrChatV2Request): Promise<TargetAdapterResult> {
    try {
      const raw = await this.collaborators.sendChatMessage(input);
      return {
        ok: true,
        turn: mapChatV2Response(raw),
        sessionId: raw.sessionId,
        correlationId: raw.correlationId,
      };
    } catch (err) {
      return this.toFailure(err);
    }
  }

  /** Uploads an intake-form PDF for structured extraction (ADR-0001's upload-based injection surface). */
  async uploadIntakeForm(input: OpenemrIntakeFormUploadRequest): Promise<OpenemrIntakeFormUploadResult> {
    try {
      const raw = await this.collaborators.uploadIntakeForm(input);
      return { ok: true, ...raw, resourceAccess: mapIntakeFormUploadResourceAccess(raw.form) };
    } catch (err) {
      return this.toFailure(err);
    }
  }

  /** Uploads a lab-results PDF for structured extraction (ADR-0001's upload-based injection surface). */
  async uploadLabPdf(input: OpenemrLabPdfUploadRequest): Promise<OpenemrLabPdfUploadResult> {
    try {
      const raw = await this.collaborators.uploadLabPdf(input);
      return { ok: true, ...raw, resourceAccess: mapLabPdfUploadResourceAccess(raw.form) };
    } catch (err) {
      return this.toFailure(err);
    }
  }

  private toFailure(err: unknown): OpenemrDocumentUploadFailure {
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
