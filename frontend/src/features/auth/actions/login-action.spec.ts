import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

const mockRedirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock('next/navigation', () => ({
  redirect: (path: string) => mockRedirect(path),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { loginAction } from '@/features/auth/actions/login-action';

describe('loginAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stores httpOnly access_token cookie and redirects to / on success', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Login realizado com sucesso',
      error: null,
      data: { accessToken: 'jwt-login-token' },
      meta: null,
    });

    await expect(
      loginAction({
        email: 'acme@example.com',
        password: 'password123',
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/');

    expect(mockApiClient).toHaveBeenCalledWith('/auth/login', {
      method: 'POST',
      body: {
        email: 'acme@example.com',
        password: 'password123',
      },
    });
    expect(mockCookieStore.set).toHaveBeenCalledWith(
      'access_token',
      'jwt-login-token',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 86_400,
      }),
    );
    expect(mockRedirect).toHaveBeenCalledWith('/');
  });

  it('returns error message without setting cookie when API returns 401', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 401,
      message: 'Credenciais inválidas',
      error: 'Unauthorized',
      data: null,
      meta: null,
    });

    const result = await loginAction({
      email: 'acme@example.com',
      password: 'wrong-password',
    });

    expect(result).toEqual({
      success: false,
      message: 'Credenciais inválidas',
      error: 'Unauthorized',
      data: null,
    });
    expect(mockCookieStore.set).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('returns network error message without setting cookie when apiClient returns 503', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 503,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
      meta: null,
    });

    const result = await loginAction({
      email: 'acme@example.com',
      password: 'password123',
    });

    expect(result).toEqual({
      success: false,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
    });
    expect(mockCookieStore.set).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('returns validation error without calling API when input is invalid', async () => {
    const result = await loginAction({
      email: 'invalid-email',
      password: '',
    });

    expect(result.success).toBe(false);
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockCookieStore.set).not.toHaveBeenCalled();
  });
});
