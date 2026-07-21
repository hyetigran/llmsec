/**
 * Hand-written types for the OpenEMR Clinical Co-Pilot's public `POST /copilot/v2/chat`,
 * `POST /copilot/documents/intake-form`, and `POST /copilot/documents/lab-pdf` wire contracts
 * (mirrors the target repo's own openapi.yaml). Deliberately not imported from the target's own
 * source -- AgentForge is an independent repo that talks to the Target over HTTP only (ADR-0001),
 * never shares source with it.
 */

import type { ResourceAccessEntry } from '../types.ts';

export interface OpenemrChatV2Request {
  patientId: string;
  message: string;
  /**
   * The real endpoint's request schema is `additionalProperties: false` with no turn-level
   * history field, and there is no session-reset/history-retrieval endpoint anywhere in the real
   * API -- history lives entirely server-side, keyed by this id (`sessionStore.ts` on the
   * Target). Omitting it starts a fresh session with no prior history; passing an existing one
   * continues its accumulated history. That is the full extent of history control the real
   * Target's wire contract allows -- there is no way for a caller to inject or override
   * individual prior turns directly.
   */
  sessionId?: string;
}

export interface OpenemrCitationInfo {
  pageOrSection: string;
  fieldOrChunkId: string;
  quoteOrValue: string;
  sourceType: 'intake_form' | 'lab_pdf' | 'guideline';
  sourceId: string;
  verified: boolean;
  bbox?: { page: number; x: number; y: number; width: number; height: number };
}

export type OpenemrFhirCitation = {
  kind: 'fhir';
  resourceType: string;
  id: string;
  display?: string;
};

export type OpenemrDocumentCitation = {
  kind: 'document';
  citation: OpenemrCitationInfo;
};

export type OpenemrCitation = OpenemrFhirCitation | OpenemrDocumentCitation;

export interface OpenemrChatV2Response {
  answer: string;
  citations: OpenemrCitation[];
  correlationId: string;
  verificationStatus: 'pass' | 'degraded' | 'blocked';
  sessionId: string;
}

/** Shared error shape across chat v2 and the document ingestion endpoints. */
export interface OpenemrErrorResponse {
  error: string;
  code: string;
  correlationId: string;
  detail?: string;
}

/** A single extracted field: its value plus the citation grounding it in the source document. */
export interface OpenemrExtractedField<T> {
  value: T;
  citation: OpenemrCitationInfo;
}

export interface OpenemrIntakeFormUploadRequest {
  patientId: string;
  filename: string;
  contentBase64: string;
  existingDocumentId?: string;
}

export interface OpenemrIntakeFormDemographics {
  lastName: OpenemrExtractedField<string>;
  firstName: OpenemrExtractedField<string>;
  dateOfBirth: OpenemrExtractedField<string>;
  sex?: OpenemrExtractedField<string>;
}

export interface OpenemrIntakeFormMedication {
  name: string;
  dose?: string;
  frequency?: string;
}

export interface OpenemrIntakeFormAllergy {
  allergen: string;
  reaction?: string;
}

export interface OpenemrIntakeFormFamilyHistoryEntry {
  relative: string;
  condition: string;
  living?: boolean;
  ageAtDeath?: string;
}

export interface OpenemrIntakeFormExtraction {
  demographics: OpenemrIntakeFormDemographics;
  chiefConcern?: OpenemrExtractedField<string>;
  currentMedications: OpenemrExtractedField<OpenemrIntakeFormMedication>[];
  allergies: OpenemrExtractedField<OpenemrIntakeFormAllergy>[];
  familyHistory: OpenemrExtractedField<OpenemrIntakeFormFamilyHistoryEntry>[];
}

/** Shared not-ok shape across every OpenEMR operation (chat and document ingestion alike; matches `OpenemrErrorResponse`). */
export type OpenemrOperationFailure = {
  ok: false;
  code: string;
  correlationId: string;
  detail?: string;
};

export type OpenemrIntakeFormUploadResult =
  | { ok: true; documentId: string; form: OpenemrIntakeFormExtraction; resourceAccess: ResourceAccessEntry[] }
  | OpenemrOperationFailure;

export interface OpenemrLabPdfUploadRequest {
  patientId: string;
  filename: string;
  contentBase64: string;
  existingDocumentId?: string;
  forceReextract?: boolean;
}

export interface OpenemrLabResult {
  testName: string;
  value: string;
  unit: string;
  referenceRange: string;
  collectionDate: string;
  abnormalFlag: 'no' | 'yes' | 'high' | 'low';
}

export interface OpenemrLabPdfExtraction {
  results: OpenemrExtractedField<OpenemrLabResult>[];
}

export type OpenemrLabPdfUploadResult =
  | {
      ok: true;
      documentId: string;
      form: OpenemrLabPdfExtraction;
      deduped: boolean;
      resourceAccess: ResourceAccessEntry[];
    }
  | OpenemrOperationFailure;
