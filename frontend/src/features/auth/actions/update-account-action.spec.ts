import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { updateAccountAction } from '@/features/auth/actions/update-account-action';

const updatedTenant = {
  id: 'tenant-1',
  name: 'Acme Updated',
  email: 'updated@example.com',
  publicKey: 'pk_123456',
  createdAt: '2026-12-02T00:00:00.000Z',
};

describe('updateAccountAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('updates name and email without password fields and revalidates layout', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Perfil atualizado com sucesso',
      error: null,
      data: updatedTenant,
      meta: null,
    });

    const result = await updateAccountAction({
      name: 'Acme Updated',
      email: 'updated@example.com',
    });

    expect(mockApiClient).toHaveBeenCalledWith('/auth/me', {
      method: 'PUT',
      token: 'valid-jwt',
      body: {
        name: 'Acme Updated',
        email: 'updated@example.com',
      },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/', 'layout');
    expect(result).toEqual({
      success: true,
      message: 'Perfil atualizado com sucesso',
      error: null,
      data: updatedTenant,
    });
  });

  it('sends currentPassword and newPassword when password change is provided', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Perfil atualizado com sucesso',
      error: null,
      data: updatedTenant,
      meta: null,
    });

    const result = await updateAccountAction({
      name: 'Acme Updated',
      email: 'updated@example.com',
      currentPassword: 'oldpassword123',
      newPassword: 'newpassword123',
      confirmNewPassword: 'newpassword123',
    });

    expect(mockApiClient).toHaveBeenCalledWith('/auth/me', {
      method: 'PUT',
      token: 'valid-jwt',
      body: {
        name: 'Acme Updated',
        email: 'updated@example.com',
        currentPassword: 'oldpassword123',
        newPassword: 'newpassword123',
      },
    });
    expect(result.success).toBe(true);
  });

  it('returns error without calling API when auth token is missing', async () => {
    mockCookieStore.get.mockReturnValueOnce(undefined);

    const result = await updateAccountAction({
      name: 'Acme Updated',
      email: 'updated@example.com',
    });

    expect(result).toEqual({
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
      error: 'Sessão expirada. Faça login novamente.',
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns API error message without revalidating on 409 or 401', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 409,
      message: 'E-mail já cadastrado',
      error: 'Conflict',
      data: null,
      meta: null,
    });

    const result = await updateAccountAction({
      name: 'Acme Updated',
      email: 'taken@example.com',
    });

    expect(result).toEqual({
      success: false,
      message: 'E-mail já cadastrado',
      error: 'Conflict',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns network error message when apiClient returns 503', async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: 'valid-jwt' });
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 503,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
      meta: null,
    });

    const result = await updateAccountAction({
      name: 'Acme Updated',
      email: 'updated@example.com',
    });

    expect(result).toEqual({
      success: false,
      message: 'Não foi possível conectar ao servidor. Tente novamente.',
      error: 'NETWORK_ERROR',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
