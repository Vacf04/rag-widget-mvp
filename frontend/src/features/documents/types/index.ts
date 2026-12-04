export type DocumentStatus = 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';

export interface KnowledgeDocument {
  id: string;
  filename: string;
  status: DocumentStatus;
  errorMessage: string | null;
  createdAt: string;
}
