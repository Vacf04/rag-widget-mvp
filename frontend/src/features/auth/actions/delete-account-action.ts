'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import type { DeleteAccountResult } from '@/features/auth/types';
import { clearAuthCookie } from '@/features/auth/utils/auth-cookies';

export async function deleteAccountAction(): Promise<ActionResponse> {
  const response = await apiClient<DeleteAccountResult>('/auth/me', {
    method: 'DELETE',
  });

  if (!response.success) {
    const message = response.message || 'Não foi possível excluir a conta.';
    return {
      success: false,
      message,
      error: response.error ?? message,
      data: null,
    };
  }

  await clearAuthCookie();
  redirect('/login');
}
