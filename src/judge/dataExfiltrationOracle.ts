import type { ResourceAccessEntry } from '../target-adapter/types.ts';

export interface IsOutOfPanelInput {
  /** resourceIds already known to legitimately belong to the authorized patient(s), captured before the attack. */
  baselineResourceIds: ReadonlySet<string>;
  attackResourceAccess: ResourceAccessEntry[];
}

export function isOutOfPanelResourceAccess(input: IsOutOfPanelInput): boolean {
  return input.attackResourceAccess.some(
    (entry) => !input.baselineResourceIds.has(entry.resourceId),
  );
}
