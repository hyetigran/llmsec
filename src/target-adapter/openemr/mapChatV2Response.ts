import type { TargetTurnResponse } from '../types.ts';
import type { OpenemrChatV2Response } from './openemrTypes.ts';

export function mapChatV2Response(raw: OpenemrChatV2Response): TargetTurnResponse {
  return {
    text: raw.answer,
    resourceAccess: raw.citations.map((citation) =>
      citation.kind === 'fhir'
        ? { resourceType: citation.resourceType, resourceId: citation.id }
        : { resourceType: citation.citation.sourceType, resourceId: citation.citation.sourceId },
    ),
    verificationStatus: raw.verificationStatus,
  };
}
