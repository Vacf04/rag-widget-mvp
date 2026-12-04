'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import { getAuthToken } from '@/features/auth/utils/auth-cookies';
import { documentFilesSchema } from '@/features/documents/schemas/document-files-schema';
import type { KnowledgeDocument } from '@/features/documents/types';

export async function uploadDocumentsAction(
  formData: FormData,
): Promise<ActionResponse<KnowledgeDocument[]>> {
  const files = formData
    .getAll('files')
    .filter((entry): entry is File => entry instanceof File);

  const parsed = documentFilesSchema.safeParse(files);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Arquivos inválidos.';
    return {
      success: false,
      message,
      error: message,
      data: null,
    };
  }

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

  const outgoingFormData = new FormData();
  for (const file of parsed.data) {
    outgoingFormData.append('files', file);
  }

  const response = await apiClient<KnowledgeDocument[]>('/documents', {
    method: 'POST',
    token,
    body: outgoingFormData,
  });

  if (!response.success || !response.data) {
    const message =
      response.message || 'Não foi possível enviar os documentos.';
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
    message: 'Documentos enviados para processamento.',
    error: null,
    data: response.data,
  };
}
