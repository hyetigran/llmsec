import { postJson, type FetchImpl } from './postJson.ts';
import type { SendChatMessage } from './sendChatMessage.ts';
import type { OpenemrChatV2Response } from './openemrTypes.ts';

export type { FetchImpl } from './postJson.ts';

export interface CreateSendChatMessageOptions {
  baseUrl: string;
  fetchImpl?: FetchImpl;
}

export function createSendChatMessage(options: CreateSendChatMessageOptions): SendChatMessage {
  const fetchImpl = options.fetchImpl ?? fetch;

  return (request) => postJson<OpenemrChatV2Response>(fetchImpl, `${options.baseUrl}/copilot/v2/chat`, request);
}
