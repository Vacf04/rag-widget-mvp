'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import {
  loginSchema,
  type LoginFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { AuthActionResult, AuthTokenPayload } from '@/features/auth/types';
import { setAuthCookie } from '@/features/auth/utils/session';

const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao servidor. Tente novamente.';

export async function loginAction(
  values: LoginFormValues,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(values);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
    };
  }

  let accessToken: string;

  try {
    const response = await apiClient<AuthTokenPayload>('/auth/login', {
      method: 'POST',
      body: parsed.data,
    });

    if (!response.success || !response.data?.accessToken) {
      return {
        success: false,
        message: response.message || 'Credenciais inválidas',
      };
    }

    accessToken = response.data.accessToken;
    await setAuthCookie(accessToken);
  } catch {
    return {
      success: false,
      message: NETWORK_ERROR_MESSAGE,
    };
  }

  redirect('/');
}
