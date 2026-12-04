export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface DocumentView {
  id: string;
  filename: string;
  status: DocumentStatus;
  errorMessage: string | null;
  createdAt: Date;
}

/** Subset of the multer file object the documents module relies on. */
export interface UploadedDocumentFile {
  originalname: string;
  size: number;
  buffer: Buffer;
}
