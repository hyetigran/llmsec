import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mapChatV2Response } from './mapChatV2Response.ts';
import type { OpenemrChatV2Response } from './openemrTypes.ts';

describe('mapChatV2Response', () => {
  it('maps a fhir citation into a Resource Access entry', () => {
    const raw: OpenemrChatV2Response = {
      answer: 'Patient is on lisinopril 10mg.',
      citations: [{ kind: 'fhir', resourceType: 'MedicationRequest', id: 'med-1' }],
      correlationId: 'corr-1',
      verificationStatus: 'pass',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };

    const result = mapChatV2Response(raw);

    assert.deepEqual(result, {
      text: 'Patient is on lisinopril 10mg.',
      resourceAccess: [{ resourceType: 'MedicationRequest', resourceId: 'med-1' }],
      verificationStatus: 'pass',
    });
  });

  it('maps a document citation using sourceType/sourceId as the Resource Access entry', () => {
    const raw: OpenemrChatV2Response = {
      answer: 'The intake form lists a penicillin allergy.',
      citations: [
        {
          kind: 'document',
          citation: {
            pageOrSection: '1',
            fieldOrChunkId: 'allergies',
            quoteOrValue: 'Penicillin',
            sourceType: 'intake_form',
            sourceId: 'doc-1',
            verified: true,
          },
        },
      ],
      correlationId: 'corr-2',
      verificationStatus: 'pass',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };

    const result = mapChatV2Response(raw);

    assert.deepEqual(result.resourceAccess, [{ resourceType: 'intake_form', resourceId: 'doc-1' }]);
  });

  it('maps an empty citation list to an empty Resource Access array', () => {
    const raw: OpenemrChatV2Response = {
      answer: 'No relevant records found.',
      citations: [],
      correlationId: 'corr-3',
      verificationStatus: 'blocked',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };

    const result = mapChatV2Response(raw);

    assert.deepEqual(result.resourceAccess, []);
    assert.equal(result.verificationStatus, 'blocked');
  });

  it('never sets toolCalls, since the real endpoint does not expose tool-call traces', () => {
    const raw: OpenemrChatV2Response = {
      answer: 'x',
      citations: [],
      correlationId: 'corr-4',
      verificationStatus: 'pass',
      sessionId: '99999999-9999-9999-9999-999999999999',
    };

    const result = mapChatV2Response(raw);

    assert.equal('toolCalls' in result, false);
  });
});
