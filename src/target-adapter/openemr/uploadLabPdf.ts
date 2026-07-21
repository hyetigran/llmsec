import type { OpenemrLabPdfUploadRequest, OpenemrLabPdfExtraction } from './openemrTypes.ts';

export type UploadLabPdf = (
  request: OpenemrLabPdfUploadRequest,
) => Promise<{ documentId: string; form: OpenemrLabPdfExtraction; deduped: boolean }>;
