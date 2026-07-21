import { postJson, type FetchImpl } from './postJson.ts';
import type { UploadIntakeForm } from './uploadIntakeForm.ts';

export interface CreateUploadIntakeFormOptions {
  baseUrl: string;
  fetchImpl?: FetchImpl;
}

export function createUploadIntakeForm(options: CreateUploadIntakeFormOptions): UploadIntakeForm {
  const fetchImpl = options.fetchImpl ?? fetch;

  return (request) =>
    postJson(fetchImpl, `${options.baseUrl}/copilot/documents/intake-form`, request);
}
