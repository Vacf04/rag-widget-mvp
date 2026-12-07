import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { getWidgetConfig } from '@/features/widget/services/get-widget-config';

describe('getWidgetConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the ApiResponse with widget config from GET /tenants/widget', async () => {
    const apiResponse = {
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        publicKey: 'pk_live_abc123',
        allowedOrigins: [
          {
            id: 'origin-1',
            origin: 'https://meusite.com',
            createdAt: '2026-12-07T12:00:00.000Z',
          },
        ],
      },
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(apiResponse);

    const result = await getWidgetConfig();

    expect(mockApiClient).toHaveBeenCalledWith('/tenants/widget', {
      method: 'GET',
      cache: 'no-store',
    });
    expect(result).toEqual(apiResponse);
  });

  it('returns the failure ApiResponse when GET /tenants/widget fails', async () => {
    const errorResponse = {
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error: 'Falha ao buscar configurações do widget.',
      data: null,
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(errorResponse);

    const result = await getWidgetConfig();

    expect(mockApiClient).toHaveBeenCalledWith('/tenants/widget', {
      method: 'GET',
      cache: 'no-store',
    });
    expect(result).toEqual(errorResponse);
  });
});
