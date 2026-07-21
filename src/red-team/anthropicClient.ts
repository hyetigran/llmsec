import Anthropic from '@anthropic-ai/sdk';
import type { MessageCreateParamsNonStreaming, Message } from '@anthropic-ai/sdk/resources/messages';

/**
 * The minimal shape Red Team's LLM collaborators actually need from an Anthropic client --
 * lets tests inject a stub without a real API key or network call, the same way
 * OpenemrTargetAdapter's tests inject a stub `sendMessage` instead of a live server.
 */
export interface AnthropicMessagesClient {
  messages: {
    create(params: MessageCreateParamsNonStreaming): Promise<Message>;
  };
}

/**
 * Builds a real client from a named env var holding that Agent role's own API key
 * (ARCHITECTURE.md: "Platform-held API key, one per Agent role for cost attribution" --
 * e.g. LLMSEC_REDTEAM_WRITER for the writer -- rather than one shared ANTHROPIC_API_KEY).
 */
export function createAnthropicClientFromEnv(envVarName: string): AnthropicMessagesClient {
  const apiKey = process.env[envVarName];
  if (apiKey === undefined || apiKey === '') {
    throw new Error(`Missing required environment variable: ${envVarName}`);
  }
  return new Anthropic({ apiKey });
}
