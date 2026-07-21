import type { OpenemrChatV2Request, OpenemrChatV2Response } from './openemrTypes.ts';

export type SendChatMessage = (request: OpenemrChatV2Request) => Promise<OpenemrChatV2Response>;
