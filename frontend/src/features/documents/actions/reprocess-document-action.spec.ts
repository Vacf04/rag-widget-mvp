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

import { reprocessDocumentAction } from '@/features/documents/actions/reprocess-document-action';

describe('reprocessDocumentAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls POST /documents/:id/reprocess, revalidates /documents and returns the PENDING document', async () => {
    const pendingDoc = {
      id: 'doc-123',
      filename: 'faq.pdf',
      status: 'PENDING' as const,
      errorMessage: null,
      createdAt: '2026-12-04T12:00:00.000Z',
    };
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Documento enviado para reprocessamento.',
      error: null,
      data: pendingDoc,
      meta: null,
    });

    const result = await reprocessDocumentAction('doc-123');

    expect(mockApiClient).toHaveBeenCalledWith('/documents/doc-123/reprocess', {
      method: 'POST',
      token: 'valid-jwt',
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/documents');
    expect(result).toEqual({
      success: true,
      message: 'Documento enviado para reprocessamento.',
      error: null,
      data: pendingDoc,
    });
  });

  it('returns the backend error message without revalidating on failure', async () => {
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 409,
      message: 'Somente documentos com falha podem ser reprocessados.',
      error: 'Conflict',
      data: null,
      meta: null,
    });

    const result = await reprocessDocumentAction('doc-ready');

    expect(result).toEqual({
      success: false,
      message: 'Somente documentos com falha podem ser reprocessados.',
      error: 'Conflict',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns session expired error without calling API when token is missing', async () => {
    mockGetAuthToken.mockResolvedValueOnce(null);

    const result = await reprocessDocumentAction('doc-123');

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
