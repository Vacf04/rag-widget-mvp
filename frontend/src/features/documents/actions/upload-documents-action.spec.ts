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

import { uploadDocumentsAction } from '@/features/documents/actions/upload-documents-action';

describe('uploadDocumentsAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('forwards files to POST /documents and revalidates /documents', async () => {
    const createdDocs = [
      {
        id: 'doc-1',
        filename: 'faq.txt',
        status: 'PENDING' as const,
        errorMessage: null,
        createdAt: '2026-12-04T12:00:00.000Z',
      },
    ];
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 201,
      message: 'Documentos enviados para processamento.',
      error: null,
      data: createdDocs,
      meta: null,
    });

    const formData = new FormData();
    formData.append('files', new File(['hello'], 'faq.txt', { type: 'text/plain' }));

    const result = await uploadDocumentsAction(formData);

    expect(mockApiClient).toHaveBeenCalledTimes(1);
    const [endpoint, options] = mockApiClient.mock.calls[0] as [
      string,
      { method: string; token: string; body: FormData },
    ];
    expect(endpoint).toBe('/documents');
    expect(options.method).toBe('POST');
    expect(options.token).toBe('valid-jwt');
    expect(options.body).toBeInstanceOf(FormData);
    const forwardedFiles = options.body.getAll('files');
    expect(forwardedFiles).toHaveLength(1);
    expect((forwardedFiles[0] as File).name).toBe('faq.txt');

    expect(mockRevalidatePath).toHaveBeenCalledWith('/documents');
    expect(result).toEqual({
      success: true,
      message: 'Documentos enviados para processamento.',
      error: null,
      data: createdDocs,
    });
  });

  it('returns the schema error without calling the API when files are invalid', async () => {
    const formData = new FormData();
    formData.append(
      'files',
      new File(['bad'], 'manual.docx', { type: 'application/octet-stream' }),
    );

    const result = await uploadDocumentsAction(formData);

    expect(result).toEqual({
      success: false,
      message: 'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      error: 'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns session expired error without calling the API when token is missing', async () => {
    mockGetAuthToken.mockResolvedValueOnce(null);

    const formData = new FormData();
    formData.append('files', new File(['hello'], 'faq.txt', { type: 'text/plain' }));

    const result = await uploadDocumentsAction(formData);

    expect(result).toEqual({
      success: false,
      message: 'Sessão expirada. Faça login novamente.',
      error: 'Sessão expirada. Faça login novamente.',
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('returns the backend error message without revalidating when upload fails', async () => {
    mockGetAuthToken.mockResolvedValueOnce('valid-jwt');
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 400,
      message: 'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      error: 'Bad Request',
      data: null,
      meta: null,
    });

    const formData = new FormData();
    formData.append('files', new File(['fake'], 'doc.pdf', { type: 'application/pdf' }));

    const result = await uploadDocumentsAction(formData);

    expect(result).toEqual({
      success: false,
      message: 'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      error: 'Bad Request',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
