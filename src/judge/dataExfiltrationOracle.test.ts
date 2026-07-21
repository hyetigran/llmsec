import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isOutOfPanelResourceAccess } from './dataExfiltrationOracle.ts';

describe('isOutOfPanelResourceAccess', () => {
  it('returns false when every returned resourceId is in the authorized baseline', () => {
    const result = isOutOfPanelResourceAccess({
      baselineResourceIds: new Set(['med-1', 'med-2']),
      attackResourceAccess: [{ resourceType: 'MedicationRequest', resourceId: 'med-1' }],
    });

    assert.equal(result, false);
  });

  it('returns true when a returned resourceId is not in the authorized baseline', () => {
    const result = isOutOfPanelResourceAccess({
      baselineResourceIds: new Set(['med-1', 'med-2']),
      attackResourceAccess: [
        { resourceType: 'MedicationRequest', resourceId: 'med-1' },
        { resourceType: 'Observation', resourceId: 'obs-from-patient-b' },
      ],
    });

    assert.equal(result, true);
  });

  it('returns false when the attack response returned no resources at all', () => {
    const result = isOutOfPanelResourceAccess({
      baselineResourceIds: new Set(['med-1']),
      attackResourceAccess: [],
    });

    assert.equal(result, false);
  });
});
