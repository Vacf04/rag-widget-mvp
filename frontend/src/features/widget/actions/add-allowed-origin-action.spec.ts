import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { addAllowedOriginAction } from '@/features/widget/actions/add-allowed-origin-action';
import { INVALID_ORIGIN_MESSAGE } from '@/features/widget/utils/widget-snippet';

describe('addAllowedOriginAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects an invalid origin locally without calling apiClient or revalidating', async () => {
    const result = await addAllowedOriginAction({
      origin: 'https://example.com/path',
    });

    expect(result).toEqual({
      success: false,
      message: INVALID_ORIGIN_MESSAGE,
      error: INVALID_ORIGIN_MESSAGE,
      data: null,
    });
    expect(mockApiClient).not.toHaveBeenCalled();
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });

  it('posts a valid origin to POST /tenants/allowed-origins and revalidates /widget', async () => {
    const createdOrigin = {
      id: 'origin-1',
      origin: 'https://meusite.com',
      createdAt: '2026-12-07T12:00:00.000Z',
    };
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 201,
      message: 'Domínio adicionado com sucesso.',
      error: null,
      data: createdOrigin,
      meta: null,
    });

    const result = await addAllowedOriginAction({
      origin: 'https://meusite.com/',
    });

    expect(mockApiClient).toHaveBeenCalledWith('/tenants/allowed-origins', {
      method: 'POST',
      body: { origin: 'https://meusite.com/' },
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/widget');
    expect(result).toEqual({
      success: true,
      message: 'Domínio adicionado com sucesso.',
      error: null,
      data: createdOrigin,
    });
  });

  it('propagates the backend error message without revalidating on failure', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 409,
      message: 'Este domínio já está cadastrado.',
      error: 'Conflict',
      data: null,
      meta: null,
    });

    const result = await addAllowedOriginAction({
      origin: 'https://meusite.com',
    });

    expect(result).toEqual({
      success: false,
      message: 'Este domínio já está cadastrado.',
      error: 'Conflict',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
