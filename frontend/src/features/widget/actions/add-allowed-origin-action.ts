'use server';

import { revalidatePath } from 'next/cache';
import { apiClient } from '@/lib/api-client';
import type { ActionResponse } from '@/types/api';
import {
  allowedOriginSchema,
  type AllowedOriginFormValues,
} from '@/features/widget/schemas/allowed-origin-schema';
import type { AllowedOrigin } from '@/features/widget/types';
import { INVALID_ORIGIN_MESSAGE } from '@/features/widget/utils/widget-snippet';

export async function addAllowedOriginAction(
  values: AllowedOriginFormValues,
): Promise<ActionResponse<AllowedOrigin>> {
  const parsed = allowedOriginSchema.safeParse(values);

  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? INVALID_ORIGIN_MESSAGE;
    return {
      success: false,
      message,
      error: message,
      data: null,
    };
  }

  const response = await apiClient<AllowedOrigin>('/tenants/allowed-origins', {
    method: 'POST',
    body: parsed.data,
  });

  if (!response.success || !response.data) {
    const message =
      response.message || 'Não foi possível adicionar o domínio.';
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
    message: response.message || 'Domínio adicionado com sucesso.',
    error: null,
    data: response.data,
  };
}
