import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAuthToken = vi.fn();

vi.mock('@/features/auth/utils/auth-cookies', () => ({
  getAuthToken: () => mockGetAuthToken(),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { getCurrentTenant } from '@/features/auth/services/get-current-tenant';

describe('getCurrentTenant service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null without calling API when auth token is absent', async () => {
    mockGetAuthToken.mockResolvedValueOnce(null);

    const tenant = await getCurrentTenant();

    expect(tenant).toBeNull();
    expect(mockApiClient).not.toHaveBeenCalled();
  });

  it('returns tenant profile when GET /auth/me succeeds', async () => {
    const profile = {
      id: 'tenant-1',
      name: 'Acme Corp',
      email: 'acme@example.com',
      publicKey: 'pk_123456',
      createdAt: '2026-12-02T00:00:00.000Z',
    };
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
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

  it('returns null when GET /auth/me fails with 401 or 500', async () => {
    mockGetAuthToken.mockResolvedValueOnce('expired-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 401,
      message: 'Unauthorized',
      error: 'Unauthorized',
      data: null,
      meta: null,
    });
    expect(await getCurrentTenant()).toBeNull();

    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error:
        'Não foi possível se comunicar com o servidor no momento. Tente novamente mais tarde.',
      data: null,
      meta: null,
    });
    expect(await getCurrentTenant()).toBeNull();
  });
});
