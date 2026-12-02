'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import {
  updateAccountSchema,
  type UpdateAccountFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { AuthActionResult, TenantProfile } from '@/features/auth/types';
import { getAuthToken } from '@/features/auth/utils/session';

const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao servidor. Tente novamente.';

export async function updateAccountAction(
  values: UpdateAccountFormValues,
): Promise<AuthActionResult<TenantProfile>> {
  const parsed = updateAccountSchema.safeParse(values);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
    };
  }

  const token = await getAuthToken();

  if (!token) {
    return {
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
    };
  }

  const payload: {
    name: string;
    email: string;
    currentPassword?: string;
    newPassword?: string;
  } = {
    name: parsed.data.name,
    email: parsed.data.email,
  };

  if (parsed.data.newPassword.length > 0) {
    payload.currentPassword = parsed.data.currentPassword;
    payload.newPassword = parsed.data.newPassword;
  }

  try {
    const response = await apiClient<TenantProfile>('/auth/me', {
      method: 'PUT',
      token,
      body: payload,
    });

    if (!response.success || !response.data) {
      return {
        success: false,
        message: response.message || 'Não foi possível atualizar os dados.',
      };
    }

    revalidatePath('/', 'layout');

    return {
      success: true,
      message: response.message || 'Dados atualizados com sucesso.',
      data: response.data,
    };
  } catch {
    return {
      success: false,
      message: NETWORK_ERROR_MESSAGE,
    };
  }
}
