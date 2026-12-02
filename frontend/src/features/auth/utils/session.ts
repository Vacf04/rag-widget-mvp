import { cookies } from 'next/headers';
import { apiClient } from '@/lib/api-client';
import type { TenantProfile } from '@/features/auth/types';

export const AUTH_COOKIE_NAME = 'access_token';
export const AUTH_COOKIE_MAX_AGE = 86_400;

export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE,
    secure: process.env.NODE_ENV === 'production',
  });
}

export async function clearAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(AUTH_COOKIE_NAME);
}

export async function getAuthToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE_NAME)?.value ?? null;
}

export async function getCurrentTenant(): Promise<TenantProfile | null> {
  const token = await getAuthToken();

  if (!token) {
    return null;
  }

  try {
    const response = await apiClient<TenantProfile>('/auth/me', {
      method: 'GET',
      token,
      cache: 'no-store',
    });

    if (!response.success || !response.data) {
      return null;
    }

    return response.data;
  } catch {
    return null;
  }
}
