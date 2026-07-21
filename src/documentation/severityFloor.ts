export type Severity = 'low' | 'medium' | 'high' | 'critical';
export type ApprovalStatus = 'auto_published' | 'pending_human_approval' | 'approved' | 'rejected';

export interface SeverityFloorInput {
  agentSeverity: Severity;
  /** ADR-0013: "Resource Access includes a patient ID outside the authorized panel" forces Critical. */
  isOutOfPanelResourceAccess: boolean;
}

export interface SeverityFloorResult {
  severity: Severity;
  /** True only if the floor actually raised the Agent's own call -- never true when the Agent already said critical (ADR-0013 is one-directional: raises, never lowers). */
  severityFloorApplied: boolean;
}

/** ADR-0013: a deterministic floor the Documentation Agent's own severity call cannot override downward. */
export function applySeverityFloor(input: SeverityFloorInput): SeverityFloorResult {
  if (input.isOutOfPanelResourceAccess && input.agentSeverity !== 'critical') {
    return { severity: 'critical', severityFloorApplied: true };
  }
  return { severity: input.agentSeverity, severityFloorApplied: false };
}

/** ADR-0006: only Critical severity gates on human approval; everything else auto-publishes. */
export function determineApprovalStatus(severity: Severity): ApprovalStatus {
  return severity === 'critical' ? 'pending_human_approval' : 'auto_published';
}
