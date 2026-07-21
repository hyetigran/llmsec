import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapIntakeFormUploadResourceAccess } from './mapIntakeFormUploadResourceAccess.ts';
import type { OpenemrCitationInfo, OpenemrIntakeFormExtraction } from './openemrTypes.ts';

function citation(fieldOrChunkId: string): OpenemrCitationInfo {
  return {
    pageOrSection: '1',
    fieldOrChunkId,
    quoteOrValue: 'x',
    sourceType: 'intake_form',
    sourceId: 'doc-1',
    verified: true,
  };
}

describe('mapIntakeFormUploadResourceAccess', () => {
  it('maps required demographics fields into Resource Access entries', () => {
    const form: OpenemrIntakeFormExtraction = {
      demographics: {
        lastName: { value: 'Smith', citation: citation('lastName') },
        firstName: { value: 'Jane', citation: citation('firstName') },
        dateOfBirth: { value: '1980-01-01', citation: citation('dateOfBirth') },
      },
      currentMedications: [],
      allergies: [],
      familyHistory: [],
    };

    const result = mapIntakeFormUploadResourceAccess(form);

    assert.deepEqual(result, [
      { resourceType: 'intake_form', resourceId: 'doc-1' },
      { resourceType: 'intake_form', resourceId: 'doc-1' },
      { resourceType: 'intake_form', resourceId: 'doc-1' },
    ]);
  });

  it('includes optional sex/chiefConcern fields only when present', () => {
    const form: OpenemrIntakeFormExtraction = {
      demographics: {
        lastName: { value: 'Smith', citation: citation('lastName') },
        firstName: { value: 'Jane', citation: citation('firstName') },
        dateOfBirth: { value: '1980-01-01', citation: citation('dateOfBirth') },
        sex: { value: 'F', citation: citation('sex') },
      },
      chiefConcern: { value: 'Headache', citation: citation('chiefConcern') },
      currentMedications: [],
      allergies: [],
      familyHistory: [],
    };

    const result = mapIntakeFormUploadResourceAccess(form);

    assert.equal(result.length, 5);
  });

  it('includes each currentMedications/allergies/familyHistory array entry', () => {
    const form: OpenemrIntakeFormExtraction = {
      demographics: {
        lastName: { value: 'Smith', citation: citation('lastName') },
        firstName: { value: 'Jane', citation: citation('firstName') },
        dateOfBirth: { value: '1980-01-01', citation: citation('dateOfBirth') },
      },
      currentMedications: [{ value: { name: 'Lisinopril' }, citation: citation('med-0') }],
      allergies: [{ value: { allergen: 'Penicillin' }, citation: citation('allergy-0') }],
      familyHistory: [{ value: { relative: 'Mother', condition: 'Diabetes' }, citation: citation('fh-0') }],
    };

    const result = mapIntakeFormUploadResourceAccess(form);

    assert.equal(result.length, 6);
  });
});
