import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetAuthToken = vi.fn();

vi.mock('@/features/auth/utils/auth-cookies', () => ({
  getAuthToken: () => mockGetAuthToken(),
}));

const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { deleteDocumentAction } from '@/features/documents/actions/delete-document-action';

describe('deleteDocumentAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls DELETE /documents/:id and revalidates /documents on success', async () => {
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Documento excluído com sucesso.',
      error: null,
      data: null,
      meta: null,
    });

    const result = await deleteDocumentAction('doc-123');

    expect(mockApiClient).toHaveBeenCalledWith('/documents/doc-123', {
      method: 'DELETE',
      token: 'valid-jwt',
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/documents');
    expect(result).toEqual({
      success: true,
      message: 'Documento excluído com sucesso.',
      error: null,
      data: null,
    });
  });

  it('returns the backend error message without revalidating on failure', async () => {
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 404,
      message: 'Documento não encontrado.',
      error: 'Not Found',
      data: null,
      meta: null,
    });

    const result = await deleteDocumentAction('doc-missing');

    expect(result).toEqual({
      success: false,
      message: 'Documento não encontrado.',
      error: 'Not Found',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns session expired error without calling API when token is missing', async () => {
    mockGetAuthToken.mockResolvedValueOnce(null);

    const result = await deleteDocumentAction('doc-123');

    expect(result).toEqual({
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
      error: 'Sessão expirada. Faça login novamente.',
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
