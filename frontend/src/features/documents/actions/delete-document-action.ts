'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';

export async function deleteDocumentAction(
  id: string,
): Promise<ActionResponse> {
  const response = await apiClient<null>(`/documents/${id}`, {
    method: 'DELETE',
  });

  if (!response.success) {
    const message =
      response.message || 'Não foi possível excluir o documento.';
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
    message: response.message || 'Documento excluído com sucesso.',
    error: null,
    data: null,
  };
}
