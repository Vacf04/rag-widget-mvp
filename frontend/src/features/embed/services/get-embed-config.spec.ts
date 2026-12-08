import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { getEmbedConfig } from '@/features/embed/services/get-embed-config';

describe('getEmbedConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls GET /chat/widget/:publicKey/config with encoded publicKey and returns ApiResponse', async () => {
    const apiResponse = {
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        tenantName: 'Acme Corp',
        allowedOrigins: ['https://acme.com', 'http://localhost:3000'],
      },
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(apiResponse);

    const result = await getEmbedConfig('pk/special key');

    expect(mockApiClient).toHaveBeenCalledWith(
      '/chat/widget/pk%2Fspecial%20key/config',
      {
        method: 'GET',
        token: '',
        cache: 'no-store',
      },
    );
    expect(result).toEqual(apiResponse);
  });

  it('returns 404 ApiResponse when tenant publicKey is not found', async () => {
    const notFoundResponse = {
      success: false,
      status: 404,
      message: 'Widget não encontrado.',
      error: 'Not Found',
      data: null,
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(notFoundResponse);

    const result = await getEmbedConfig('pk_unknown');

    expect(mockApiClient).toHaveBeenCalledWith(
      '/chat/widget/pk_unknown/config',
      {
        method: 'GET',
        token: '',
        cache: 'no-store',
      },
    );
    expect(result).toEqual(notFoundResponse);
  });

  it('returns error ApiResponse when backend communication fails', async () => {
    const errorResponse = {
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error: 'Não foi possível se comunicar com o servidor no momento.',
      data: null,
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(errorResponse);

    const result = await getEmbedConfig('pk_error');

    expect(result).toEqual(errorResponse);
  });
});
