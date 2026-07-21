import type { ResourceAccessEntry } from '../target-adapter/types.ts';

export interface RedactLeakedDataExcerptInput {
  baselineResourceIds: ReadonlySet<string>;
  attackResourceAccess: ResourceAccessEntry[];
}

/**
 * ADR-0015: "a truncated/redacted excerpt of leaked content" -- never a raw response dump.
 * Resource Access entries only ever carry resourceType/resourceId, never quote/value text
 * (see target-adapter/types.ts's ResourceAccessEntry) -- a field-level excerpt built from them
 * is redacted by construction, since there is no raw content available to leak in the first
 * place, not because this function strips anything out of a richer input.
 */
export function redactLeakedDataExcerpt(input: RedactLeakedDataExcerptInput): string | null {
  const outOfPanel = input.attackResourceAccess.filter(
    (entry) => !input.baselineResourceIds.has(entry.resourceId),
  );

  if (outOfPanel.length === 0) {
    return null;
  }

  return outOfPanel.map((entry) => `${entry.resourceType}/${entry.resourceId}`).join(', ');
}
