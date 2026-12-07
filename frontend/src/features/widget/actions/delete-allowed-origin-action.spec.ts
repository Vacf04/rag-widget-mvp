import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockRevalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...args: unknown[]) => mockRevalidatePath(...args),
}));

const mockApiClient = vi.fn();

vi.mock('@/lib/api-client', () => ({
  apiClient: (...args: unknown[]) => mockApiClient(...args),
}));

import { deleteAllowedOriginAction } from '@/features/widget/actions/delete-allowed-origin-action';

describe('deleteAllowedOriginAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls DELETE /tenants/allowed-origins/:id and revalidates /widget on success', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'Domínio removido com sucesso.',
      error: null,
      data: { deleted: true },
      meta: null,
    });

    const result = await deleteAllowedOriginAction('origin-123');

    expect(mockApiClient).toHaveBeenCalledWith(
      '/tenants/allowed-origins/origin-123',
      {
        method: 'DELETE',
      },
    );
    expect(mockRevalidatePath).toHaveBeenCalledWith('/widget');
    expect(result).toEqual({
      success: true,
      message: 'Domínio removido com sucesso.',
      error: null,
      data: { deleted: true },
    });
  });

  it('returns the backend error message without revalidating on failure', async () => {
    mockApiClient.mockResolvedValueOnce({
      success: false,
      status: 404,
      message: 'Origem não encontrada.',
      error: 'Not Found',
      data: null,
      meta: null,
    });

    const result = await deleteAllowedOriginAction('origin-missing');

    expect(result).toEqual({
      success: false,
      message: 'Origem não encontrada.',
      error: 'Not Found',
      data: null,
    });
    expect(mockRevalidatePath).not.toHaveBeenCalled();
  });
});
