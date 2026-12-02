import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  getAuthToken,
  getCurrentTenant,
  setAuthCookie,
} from '@/features/auth/utils/session';

describe('session utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('setAuthCookie sets access_token with httpOnly and 24h maxAge flags', async () => {
    await setAuthCookie('jwt-token-123');

    expect(mockCookieStore.set).toHaveBeenCalledWith(
      AUTH_COOKIE_NAME,
      'jwt-token-123',
      {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: AUTH_COOKIE_MAX_AGE,
        secure: false,
      },
    );
  });

  it('clearAuthCookie deletes access_token cookie', async () => {
    await clearAuthCookie();

    expect(mockCookieStore.delete).toHaveBeenCalledWith(AUTH_COOKIE_NAME);
  });

  it('getAuthToken returns token value when present and null when absent', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'jwt-token-123' });
    expect(await getAuthToken()).toBe('jwt-token-123');

    mockCookieStore.get.mockReturnValueOnce(undefined);
    expect(await getAuthToken()).toBeNull();
  });

  it('getCurrentTenant returns null without calling API when cookie is absent', async () => {
    mockCookieStore.get.mockReturnValueOnce(undefined);

    const tenant = await getCurrentTenant();

    expect(tenant).toBeNull();
    expect(mockApiClient).not.toHaveBeenCalled();
  });

  it('getCurrentTenant returns tenant profile when GET /auth/me succeeds', async () => {
    const profile = {
      id: 'tenant-1',
      name: 'Acme Corp',
      email: 'acme@example.com',
      publicKey: 'pk_123456',
      createdAt: '2026-12-02T00:00:00.000Z',
    };
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: profile,
      meta: null,
    });

    const tenant = await getCurrentTenant();

    expect(mockApiClient).toHaveBeenCalledWith('/auth/me', {
      method: 'GET',
      token: 'valid-jwt',
      cache: 'no-store',
    });
    expect(tenant).toEqual(profile);
  });

  it('getCurrentTenant returns null when GET /auth/me returns 401 or throws', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'expired-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
      data: null,
      meta: null,
    });
    expect(await getCurrentTenant()).toBeNull();

    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockRejectedValueOnce(new Error('Network error'));
    expect(await getCurrentTenant()).toBeNull();
  });
});
