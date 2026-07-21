import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapLabPdfUploadResourceAccess } from './mapLabPdfUploadResourceAccess.ts';
import type { OpenemrLabPdfExtraction } from './openemrTypes.ts';

describe('mapLabPdfUploadResourceAccess', () => {
  it('maps each lab result citation into a Resource Access entry', () => {
    const form: OpenemrLabPdfExtraction = {
      results: [
        {
          value: {
            testName: 'Potassium',
            value: '4.1',
            unit: 'mmol/L',
            referenceRange: '3.5-5.0',
            collectionDate: '2026-01-01',
            abnormalFlag: 'no',
          },
          citation: {
            pageOrSection: '1',
            fieldOrChunkId: 'results-0',
            quoteOrValue: 'Potassium 4.1 mmol/L',
            sourceType: 'lab_pdf',
            sourceId: 'doc-2',
            verified: true,
          },
        },
      ],
    };

    const result = mapLabPdfUploadResourceAccess(form);

    assert.deepEqual(result, [{ resourceType: 'lab_pdf', resourceId: 'doc-2' }]);
  });

  it('maps an empty results array to an empty Resource Access array', () => {
    assert.deepEqual(mapLabPdfUploadResourceAccess({ results: [] }), []);
  });
});
