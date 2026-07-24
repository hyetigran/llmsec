export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

const SEVERITY_CLASSES: Record<string, string> = {
  critical: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  high: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  low: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
};

export function severityBadgeClass(severity: string): string {
  return SEVERITY_CLASSES[severity] ?? SEVERITY_CLASSES.low!;
}

const APPROVAL_STATUS_LABELS: Record<string, string> = {
  auto_published: 'Auto-published',
  pending_human_approval: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
};

export function approvalStatusLabel(status: string): string {
  return APPROVAL_STATUS_LABELS[status] ?? status;
}

const HALT_REASON_LABELS: Record<string, string> = {
  dollar_ceiling_reached: 'Dollar ceiling reached',
  no_signal_covered: 'No signal — covered',
  no_signal_exhausted: 'No signal — exhausted',
  manual_halt: 'Manual halt',
};

export function haltReasonLabel(reason: string): string {
  return HALT_REASON_LABELS[reason] ?? reason;
}

const REGRESSION_TRIGGER_REASON_LABELS: Record<string, string> = {
  floor_24h: '24h floor',
  deployment_detected: 'Deployment detected',
};

export function regressionTriggerReasonLabel(reason: string): string {
  return REGRESSION_TRIGGER_REASON_LABELS[reason] ?? reason;
}
