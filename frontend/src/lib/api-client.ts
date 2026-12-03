import { cookies } from 'next/headers';
import { env } from '@/lib/env';
import type { ApiResponse } from '@/types/api';

const AUTH_COOKIE_NAME = 'access_token';

export type ApiClientOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  token?: string;
  params?: Record<string, unknown>;
};

function getBaseUrl(): string {
  return (env.INTERNAL_API_URL || env.NEXT_PUBLIC_API_URL).replace(/\/+$/, '');
}

export async function apiClient<T>(
  endpoint: string,
  options: ApiClientOptions = {},
): Promise<ApiResponse<T>> {
  try {
    const { params, token, body, ...fetchOptions } = options;

    const normalizedEndpoint = endpoint.startsWith('/')
      ? endpoint
      : `/${endpoint}`;
    const fullUrl = new URL(`${getBaseUrl()}${normalizedEndpoint}`);

    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') {
          fullUrl.searchParams.set(key, String(value));
        }
      });
    }

    const accessToken =
      token ?? (await cookies()).get(AUTH_COOKIE_NAME)?.value;
    const isFormData =
      typeof FormData !== 'undefined' && body instanceof FormData;

    let serializedBody: BodyInit | undefined;
    if (isFormData) {
      serializedBody = body as FormData;
    } else if (body !== undefined) {
      serializedBody = JSON.stringify(body);
    }

    const response = await fetch(fullUrl.toString(), {
      ...fetchOptions,
      body: serializedBody,
      headers: {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...fetchOptions.headers,
      },
    });

    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      const text = await response.text();
      console.error(
        `[API Client Non-JSON Response] no endpoint ${endpoint} (Status ${response.status}):`,
        text.slice(0, 300),
      );
      return {
        success: false,
        status: response.status,
        message: `Erro na resposta do servidor (Status ${response.status})`,
        error: `O servidor retornou uma resposta inesperada (Status ${response.status}).`,
        data: null,
        meta: null,
      };
    }

    const rawData = (await response.json()) as Record<string, unknown>;

    const rawMessage = rawData.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join(', ')
      : typeof rawMessage === 'string'
        ? rawMessage
        : '';

    return {
      success: (rawData.success as boolean) ?? false,
      status: (rawData.status as number) ?? response.status,
      message,
      error: (rawData.error as ApiResponse<T>['error']) ?? null,
      data: (rawData.data as T) ?? null,
      meta: (rawData.meta as ApiResponse<T>['meta']) ?? null,
    };
  } catch (error: unknown) {
    console.error(`[API Client Error] no endpoint ${endpoint}:`, error);

    if (error && typeof error === 'object' && 'digest' in error) {
      if (
        typeof error.digest === 'string' &&
        error.digest.startsWith('NEXT_REDIRECT')
      ) {
        throw error;
      }
    }

    return {
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error:
        'Não foi possível se comunicar com o servidor no momento. Tente novamente mais tarde.',
      data: null,
      meta: null,
    };
  }
}
