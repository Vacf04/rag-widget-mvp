'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import type { KnowledgeDocument } from '@/features/documents/types';

export async function reprocessDocumentAction(
  id: string,
): Promise<ActionResponse<KnowledgeDocument>> {
  const response = await apiClient<KnowledgeDocument>(
    `/documents/${id}/reprocess`,
    {
      method: 'POST',
    },
  );

  if (!response.success || !response.data) {
    const message =
      response.message || 'Não foi possível reprocessar o documento.';
    return {
      success: false,
      message,
      error: response.error ?? message,
      data: null,
    };
  }

  revalidatePath('/documents');

  return {
    success: true,
    message: response.message || 'Documento enviado para reprocessamento.',
    error: null,
    data: response.data,
  };
}
