import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/api-client';

const mockGet = vi.fn();

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => ({
    get: mockGet,
  })),
}));

describe('apiClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('attaches Bearer token from cookie and returns standardized ApiResponse on success', async () => {
    mockGet.mockReturnValue({ value: 'valid-jwt-token' });

    const mockResponse = {
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: { id: 'tenant-1', name: 'Acme' },
      meta: null,
    };

    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      headers: {
        get: (h: string) =>
          h.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      json: async () => mockResponse,
    });

    const result = await apiClient('/auth/me');

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/auth/me'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer valid-jwt-token',
          'Content-Type': 'application/json',
        }),
      }),
    );
    expect(result).toEqual(mockResponse);
  });

  it('formats search params properly into URL ignoring empty/null/undefined', async () => {
    mockGet.mockReturnValue(undefined);

    global.fetch = vi.fn().mockResolvedValue({
      status: 200,
      headers: {
        get: (h: string) =>
          h.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      json: async () => ({ success: true, status: 200, data: [], meta: null }),
    });

    await apiClient('/conversations', {
      params: { page: 1, limit: 10, search: 'test', empty: '', skipped: null },
    });

    const calledUrl = String(vi.mocked(global.fetch).mock.calls[0][0]);
    expect(calledUrl).toContain('page=1');
    expect(calledUrl).toContain('limit=10');
    expect(calledUrl).toContain('search=test');
    expect(calledUrl).not.toContain('empty');
    expect(calledUrl).not.toContain('skipped');
  });

  it('returns standardized error envelope on non-JSON response', async () => {
    mockGet.mockReturnValue(undefined);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    global.fetch = vi.fn().mockResolvedValue({
      status: 502,
      headers: {
        get: () => 'text/html',
      },
      text: async () => '<html>502 Bad Gateway</html>',
    });

    const result = await apiClient('/health');

    expect(result).toEqual({
      success: false,
      status: 502,
      message: 'Erro na resposta do servidor (Status 502)',
      error: 'O servidor retornou uma resposta inesperada (Status 502).',
      data: null,
      meta: null,
    });
    consoleSpy.mockRestore();
  });

  it('returns connection error envelope when fetch throws', async () => {
    mockGet.mockReturnValue(undefined);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));

    const result = await apiClient('/health');

    expect(result).toEqual({
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error:
        'Não foi possível se comunicar com o servidor no momento. Tente novamente mais tarde.',
      data: null,
      meta: null,
    });
    consoleSpy.mockRestore();
  });

  it('returns general validation error message as returned by backend', async () => {
    mockGet.mockReturnValue(undefined);

    global.fetch = vi.fn().mockResolvedValue({
      status: 400,
      headers: {
        get: (h: string) =>
          h.toLowerCase() === 'content-type' ? 'application/json' : null,
      },
      json: async () => ({
        success: false,
        status: 400,
        message:
          'email must be an email, password must be longer than or equal to 8 characters',
        error: 'Bad Request',
        data: null,
        meta: null,
      }),
    });

    const result = await apiClient('/auth/register');

    expect(result).toEqual({
      success: false,
      status: 400,
      message:
        'email must be an email, password must be longer than or equal to 8 characters',
      error: 'Bad Request',
      data: null,
      meta: null,
    });
  });
});
