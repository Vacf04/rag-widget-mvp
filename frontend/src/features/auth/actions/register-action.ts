'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import {
  registerSchema,
  type RegisterFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { AuthTokenPayload } from '@/features/auth/types';
import { setAuthCookie } from '@/features/auth/utils/auth-cookies';

export async function registerAction(
  values: RegisterFormValues,
): Promise<ActionResponse> {
  const parsed = registerSchema.safeParse(values);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    return {
      success: false,
      message,
      error: message,
      data: null,
    };
  }

  const response = await apiClient<AuthTokenPayload>('/auth/register', {
    method: 'POST',
    body: {
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
    },
  });

  if (!response.success || !response.data?.accessToken) {
    const message = response.message || 'Não foi possível concluir o cadastro.';
    return {
      success: false,
      message,
      error: response.error ?? message,
      data: null,
    };
  }

  await setAuthCookie(response.data.accessToken);
  redirect('/');
}
