import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

import {
  AUTH_COOKIE_MAX_AGE,
  AUTH_COOKIE_NAME,
  clearAuthCookie,
  getAuthToken,
  setAuthCookie,
} from '@/features/auth/utils/auth-cookies';

describe('auth-cookies utils', () => {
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
});
