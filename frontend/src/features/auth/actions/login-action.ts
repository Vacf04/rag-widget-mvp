'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import {
  loginSchema,
  type LoginFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { AuthTokenPayload } from '@/features/auth/types';
import { setAuthCookie } from '@/features/auth/utils/auth-cookies';

export async function loginAction(
  values: LoginFormValues,
): Promise<ActionResponse> {
  const parsed = loginSchema.safeParse(values);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Dados inválidos.';
    return {
      success: false,
      message,
      error: message,
      data: null,
    };
  }

  const response = await apiClient<AuthTokenPayload>('/auth/login', {
    method: 'POST',
    body: parsed.data,
  });

  if (!response.success || !response.data?.accessToken) {
    const message = response.message || 'Credenciais inválidas';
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
