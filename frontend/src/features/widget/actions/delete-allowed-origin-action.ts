'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import type { DeleteAllowedOriginResult } from '@/features/widget/types';

export async function deleteAllowedOriginAction(
  id: string,
): Promise<ActionResponse<DeleteAllowedOriginResult>> {
  const response = await apiClient<DeleteAllowedOriginResult>(
    `/tenants/allowed-origins/${id}`,
    {
      method: 'DELETE',
    },
  );

  if (!response.success || !response.data) {
    const message = response.message || 'Não foi possível remover o domínio.';
    return {
      success: false,
      message,
      error: response.error ?? message,
      data: null,
    };
  }

  revalidatePath('/widget');

  return {
    success: true,
    message: response.message || 'Domínio removido com sucesso.',
    error: null,
    data: response.data,
  };
}
