import type { ApiResponse } from '@/types/api';
import { env } from '@/lib/env';

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  token?: string;
};

function getBaseUrl(): string {
  if (typeof window === 'undefined' && env.INTERNAL_API_URL) {
    return env.INTERNAL_API_URL;
  }
  return env.NEXT_PUBLIC_API_URL;
}

export async function apiClient<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiResponse<T>> {
  const { body, token, headers, ...rest } = options;

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const mergedHeaders = new Headers(headers);

  if (!isFormData && body !== undefined && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  if (token) {
    mergedHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${getBaseUrl()}${path}`, {
    ...rest,
    headers: mergedHeaders,
    body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
  });

  return (await response.json()) as ApiResponse<T>;
}
