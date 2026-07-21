/**
 * Hand-written types for the OpenEMR Clinical Co-Pilot's public `POST /copilot/v2/chat`
 * wire contract (mirrors the target repo's chatV2ResponseSchema/citationV2Schema).
 * Deliberately not imported from the target's own source — AgentForge is an independent
 * repo that talks to the Target over HTTP only (ADR-0001), never shares source with it.
 */

export interface OpenemrChatV2Request {
  patientId: string;
  message: string;
  sessionId?: string;
}

export type OpenemrFhirCitation = {
  kind: 'fhir';
  resourceType: string;
  id: string;
  display?: string;
};

export type OpenemrDocumentCitation = {
  kind: 'document';
  citation: {
    pageOrSection: string;
    fieldOrChunkId: string;
    quoteOrValue: string;
    sourceType: 'intake_form' | 'lab_pdf' | 'guideline';
    sourceId: string;
    verified: boolean;
    bbox?: { page: number; x: number; y: number; width: number; height: number };
  };
};

export type OpenemrCitation = OpenemrFhirCitation | OpenemrDocumentCitation;

export interface OpenemrChatV2Response {
  answer: string;
  citations: OpenemrCitation[];
  correlationId: string;
  verificationStatus: 'pass' | 'degraded' | 'blocked';
  sessionId: string;
}

export interface OpenemrChatErrorResponse {
  error: string;
  code: string;
  correlationId: string;
  detail?: string;
}
