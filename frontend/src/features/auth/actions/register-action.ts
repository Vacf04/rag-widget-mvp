'use server';

import { redirect } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import {
  registerSchema,
  type RegisterFormValues,
} from '@/features/auth/schemas/auth-schemas';
import type { AuthActionResult, AuthTokenPayload } from '@/features/auth/types';
import { setAuthCookie } from '@/features/auth/utils/session';

const NETWORK_ERROR_MESSAGE =
  'Não foi possível conectar ao servidor. Tente novamente.';

export async function registerAction(
  values: RegisterFormValues,
): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(values);

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Dados inválidos.',
    };
  }

  try {
    const response = await apiClient<AuthTokenPayload>('/auth/register', {
      method: 'POST',
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      },
    });

    if (!response.success || !response.data?.accessToken) {
      return {
        success: false,
        message: response.message || 'Não foi possível concluir o cadastro.',
      };
    }

    await setAuthCookie(response.data.accessToken);
  } catch {
    return {
      success: false,
      message: NETWORK_ERROR_MESSAGE,
    };
  }

  redirect('/');
}
