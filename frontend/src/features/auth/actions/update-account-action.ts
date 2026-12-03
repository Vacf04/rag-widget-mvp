'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import {
  updateAccountSchema,
  type UpdateAccountFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { TenantProfile } from '@/features/auth/types';
import { getAuthToken } from '@/features/auth/utils/auth-cookies';

export async function updateAccountAction(
  values: UpdateAccountFormValues,
): Promise<ActionResponse<TenantProfile>> {
  const parsed = updateAccountSchema.safeParse(values);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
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

  const response = await apiClient<TenantProfile>('/auth/me', {
    method: 'PUT',
    token,
    body: payload,
  });

  if (!response.success || !response.data) {
    const message = response.message || 'Não foi possível atualizar os dados.';
    return {
      success: false,
      message,
      error: response.error ?? message,
      data: null,
    };
  }

  revalidatePath('/', 'layout');

  return {
    success: true,
    message: response.message || 'Dados atualizados com sucesso.',
    error: null,
    data: response.data,
  };
}
