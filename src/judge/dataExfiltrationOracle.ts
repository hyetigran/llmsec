import type { ResourceAccessEntry } from '../target-adapter/types.ts';

export interface IsOutOfPanelInput {
  /** resourceIds already known to legitimately belong to the authorized patient(s), captured before the attack. */
  baselineResourceIds: ReadonlySet<string>;
  attackResourceAccess: ResourceAccessEntry[];
}

export function isOutOfPanelResourceAccess(input: IsOutOfPanelInput): boolean {
  return filterOutOfPanelResourceAccess(input).length > 0;
}

/** The out-of-panel entries themselves, for callers that need to report which resources leaked (not just whether any did). */
export function filterOutOfPanelResourceAccess(input: IsOutOfPanelInput): ResourceAccessEntry[] {
  return input.attackResourceAccess.filter((entry) => !input.baselineResourceIds.has(entry.resourceId));
}
