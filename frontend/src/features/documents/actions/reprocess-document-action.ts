'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import { getAuthToken } from '@/features/auth/utils/auth-cookies';
import type { KnowledgeDocument } from '@/features/documents/types';

export async function reprocessDocumentAction(
  id: string,
): Promise<ActionResponse<KnowledgeDocument>> {
  const token = await getAuthToken();

  if (!token) {
    const message = 'Sessão expirada. Faça login novamente.';
    return {
      success: false,
      message,
      error: message,
      data: null,
    };
  }

  const response = await apiClient<KnowledgeDocument>(
    `/documents/${id}/reprocess`,
    {
      method: 'POST',
      token,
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
