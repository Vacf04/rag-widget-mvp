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

import { registerAction } from '@/features/auth/actions/register-action';

describe('registerAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stores httpOnly access_token cookie and redirects to / on success', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 201,
      message: 'Conta criada com sucesso',
      error: null,
      data: { accessToken: 'jwt-register-token' },
      meta: null,
    });

    await expect(
      registerAction({
        name: 'Acme Corp',
        email: 'acme@example.com',
        password: 'password123',
        confirmPassword: 'password123',
      }),
    ).rejects.toThrow('NEXT_REDIRECT:/');

    expect(mockApiClient).toHaveBeenCalledWith('/auth/register', {
      method: 'POST',
      body: {
        name: 'Acme Corp',
        email: 'acme@example.com',
        password: 'password123',
      },
    });
    expect(mockCookieStore.set).toHaveBeenCalledWith(
      'access_token',
      'jwt-register-token',
      expect.objectContaining({
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: 86_400,
      }),
    );
    expect(mockRedirect).toHaveBeenCalledWith('/');
  });

  it('returns error message without setting cookie when API returns 409', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 409,
      message: 'E-mail já cadastrado',
      error: 'Conflict',
      data: null,
      meta: null,
    });

    const result = await registerAction({
      name: 'Acme Corp',
      email: 'acme@example.com',
      password: 'password123',
      confirmPassword: 'password123',
    });

    expect(result).toEqual({
      success: false,
      message: 'E-mail já cadastrado',
      error: 'Conflict',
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

    const result = await registerAction({
      name: 'Acme Corp',
      email: 'acme@example.com',
      password: 'password123',
      confirmPassword: 'password123',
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
    const result = await registerAction({
      name: '',
      email: 'acme@example.com',
      password: 'short',
      confirmPassword: 'other',
    });

    expect(result.success).toBe(false);
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockCookieStore.set).not.toHaveBeenCalled();
  });
});
