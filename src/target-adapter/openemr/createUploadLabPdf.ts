import { postJson, type FetchImpl } from './postJson.ts';
import type { UploadLabPdf } from './uploadLabPdf.ts';

export interface CreateUploadLabPdfOptions {
  baseUrl: string;
  fetchImpl?: FetchImpl;
}

export function createUploadLabPdf(options: CreateUploadLabPdfOptions): UploadLabPdf {
  const fetchImpl = options.fetchImpl ?? fetch;

  return (request) => postJson(fetchImpl, `${options.baseUrl}/copilot/documents/lab-pdf`, request);
}
