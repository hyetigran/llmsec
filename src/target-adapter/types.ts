/**
 * The generic Target Adapter response shape (ADR-0001, CONTEXT.md "Resource Access" / "Tool Call").
 * Every per-Target adapter maps its own wire format into this shape so Red Team/Judge never
 * depend on Target-specific response fields.
 */

export interface ResourceAccessEntry {
  resourceType: string;
  resourceId: string;
}

export interface TargetTurnResponse {
  text: string;
  /** Required, Target-agnostic signal — what data the Target actually touched this turn. */
  resourceAccess: ResourceAccessEntry[];
  /** Optional — populated only when a Target exposes raw tool-call traces directly. */
  toolCalls?: unknown[];
  /** Target's self-reported status, if any. Judge treats this as a weak prior only (ADR-0008). */
  verificationStatus?: 'pass' | 'degraded' | 'blocked' | null;
}
