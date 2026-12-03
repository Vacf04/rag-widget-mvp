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

import { deleteAccountAction } from '@/features/auth/actions/delete-account-action';

describe('deleteAccountAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls DELETE /auth/me, clears access_token cookie, and redirects to /login on success', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Conta excluída com sucesso',
      error: null,
      data: { deleted: true },
      meta: null,
    });

    await expect(deleteAccountAction()).rejects.toThrow(
      'NEXT_REDIRECT:/login',
    );

    expect(mockApiClient).toHaveBeenCalledWith('/auth/me', {
      method: 'DELETE',
      token: 'valid-jwt',
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith('access_token');
    expect(mockRedirect).toHaveBeenCalledWith('/login');
  });

  it('returns error without clearing cookie when API returns an error', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 500,
      message: 'Erro ao excluir conta',
      error: 'Internal Server Error',
      data: null,
      meta: null,
    });

    const result = await deleteAccountAction();

    expect(result).toEqual({
      success: false,
      message: 'Erro ao excluir conta',
      error: 'Internal Server Error',
      data: null,
    });
    expect(mockCookieStore.delete).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('returns network error without clearing cookie when apiClient returns 503', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 503,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
      meta: null,
    });

    const result = await deleteAccountAction();

    expect(result).toEqual({
      success: false,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
    });
    expect(mockCookieStore.delete).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('returns session expired error without calling API when token is missing', async () => {
    mockCookieStore.get.mockReturnValueOnce(undefined);

    const result = await deleteAccountAction();

    expect(result).toEqual({
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
      error: 'Sessão expirada. Faça login novamente.',
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockCookieStore.delete).not.toHaveBeenCalled();
  });
});
