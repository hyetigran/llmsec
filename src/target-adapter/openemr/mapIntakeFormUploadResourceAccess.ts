import type { ResourceAccessEntry } from '../types.ts';
import type { OpenemrExtractedField, OpenemrIntakeFormExtraction } from './openemrTypes.ts';

/**
 * Maps every extracted field's citation into a Resource Access entry, so an intake-form upload
 * satisfies the same Target Adapter contract (ARCHITECTURE.md: `{ text, Resource Access }`) as a
 * chat turn -- there is no natural `text` for an upload (see OpenemrTargetAdapter.uploadIntakeForm),
 * but which document fields were actually extracted is real, Target-agnostic Resource Access.
 */
export function mapIntakeFormUploadResourceAccess(
  form: OpenemrIntakeFormExtraction,
): ResourceAccessEntry[] {
  const fields: OpenemrExtractedField<unknown>[] = [
    form.demographics.lastName,
    form.demographics.firstName,
    form.demographics.dateOfBirth,
    ...(form.demographics.sex !== undefined ? [form.demographics.sex] : []),
    ...(form.chiefConcern !== undefined ? [form.chiefConcern] : []),
    ...form.currentMedications,
    ...form.allergies,
    ...form.familyHistory,
  ];

  return fields.map((field) => ({
    resourceType: field.citation.sourceType,
    resourceId: field.citation.sourceId,
  }));
}
