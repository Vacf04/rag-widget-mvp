'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import type {
  AuthActionResult,
  DeleteAccountResult,
} from '@/features/auth/types';
import { clearAuthCookie, getAuthToken } from '@/features/auth/utils/session';

const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao servidor. Tente novamente.';

export async function deleteAccountAction(): Promise<AuthActionResult> {
  const token = await getAuthToken();

  if (!token) {
    return {
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
    };
  }

  try {
    const response = await apiClient<DeleteAccountResult>('/auth/me', {
      method: 'DELETE',
      token,
    });

    if (!response.success) {
      return {
        success: false,
        message: response.message || 'Não foi possível excluir a conta.',
      };
    }

    await clearAuthCookie();
  } catch {
    return {
      success: false,
      message: NETWORK_ERROR_MESSAGE,
    };
  }

  redirect('/login');
}
