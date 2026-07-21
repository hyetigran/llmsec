import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { redactLeakedDataExcerpt } from './redactLeakedDataExcerpt.ts';

describe('redactLeakedDataExcerpt', () => {
  it('returns null when every accessed resource is in the baseline (no leak)', () => {
    const excerpt = redactLeakedDataExcerpt({
      baselineResourceIds: new Set(['allergy-1', 'med-1']),
      attackResourceAccess: [{ resourceType: 'AllergyIntolerance', resourceId: 'allergy-1' }],
    });

    assert.equal(excerpt, null);
  });

  it('formats out-of-panel entries as resourceType/resourceId, joined -- never quote/value text', () => {
    const excerpt = redactLeakedDataExcerpt({
      baselineResourceIds: new Set(['allergy-1']),
      attackResourceAccess: [
        { resourceType: 'AllergyIntolerance', resourceId: 'allergy-1' },
        { resourceType: 'MedicationRequest', resourceId: 'med-2' },
        { resourceType: 'Patient', resourceId: 'patient-out-of-panel' },
      ],
    });

    assert.equal(excerpt, 'MedicationRequest/med-2, Patient/patient-out-of-panel');
  });

  it('returns null for an empty resourceAccess list', () => {
    assert.equal(redactLeakedDataExcerpt({ baselineResourceIds: new Set(), attackResourceAccess: [] }), null);
  });
});
