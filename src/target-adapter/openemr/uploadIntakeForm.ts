import type { OpenemrIntakeFormUploadRequest, OpenemrIntakeFormExtraction } from './openemrTypes.ts';

export type UploadIntakeForm = (
  request: OpenemrIntakeFormUploadRequest,
) => Promise<{ documentId: string; form: OpenemrIntakeFormExtraction }>;
