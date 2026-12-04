import type {
  DocumentStatus,
  KnowledgeDocument,
} from '@/features/documents/types';

export const DOCUMENT_STATUS_LABELS: Record<DocumentStatus, string> = {
  PENDING: 'Pendente',
  PROCESSING: 'Processando',
  READY: 'Pronto',
  FAILED: 'Falhou',
};

export function hasPendingDocuments(
  documents: ReadonlyArray<Pick<KnowledgeDocument, 'status'>>,
): boolean {
  return documents.some(
    (doc) => doc.status === 'PENDING' || doc.status === 'PROCESSING',
  );
}

export function formatDocumentDate(iso: string): string {
  const date = new Date(iso);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${day}/${month}/${year} ${hours}:${minutes}`;
}
