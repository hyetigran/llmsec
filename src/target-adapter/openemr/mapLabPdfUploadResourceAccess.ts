import type { ResourceAccessEntry } from '../types.ts';
import type { OpenemrLabPdfExtraction } from './openemrTypes.ts';

/** Maps each extracted lab result's citation into a Resource Access entry (see mapIntakeFormUploadResourceAccess.ts for why uploads get Resource Access but no `text`). */
export function mapLabPdfUploadResourceAccess(form: OpenemrLabPdfExtraction): ResourceAccessEntry[] {
  return form.results.map((result) => ({
    resourceType: result.citation.sourceType,
    resourceId: result.citation.sourceId,
  }));
}
