import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { getDocuments } from '@/features/documents/services/get-documents';

describe('getDocuments', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the ApiResponse with documents from GET /documents', async () => {
    const apiResponse = {
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: [
        {
          id: 'doc-1',
          filename: 'faq.txt',
          status: 'READY' as const,
          errorMessage: null,
          createdAt: '2026-12-04T12:00:00.000Z',
        },
      ],
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(apiResponse);

    const result = await getDocuments();

    expect(mockApiClient).toHaveBeenCalledWith('/documents', {
      method: 'GET',
      cache: 'no-store',
    });
    expect(result).toEqual(apiResponse);
  });

  it('returns the failure ApiResponse when GET /documents fails', async () => {
    const errorResponse = {
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error: 'Falha ao buscar documentos.',
      data: null,
      meta: null,
    };
    mockApiClient.mockResolvedValueOnce(errorResponse);

    const result = await getDocuments();

    expect(mockApiClient).toHaveBeenCalledWith('/documents', {
      method: 'GET',
      cache: 'no-store',
    });
    expect(result).toEqual(errorResponse);
  });
});
