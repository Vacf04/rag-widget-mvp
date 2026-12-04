import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { KnowledgeDocument } from '@/features/documents/types';

export async function getDocuments(): Promise<
  ApiResponse<KnowledgeDocument[]>
> {
  return apiClient<KnowledgeDocument[]>('/documents', {
    method: 'GET',
    cache: 'no-store',
  });
}
