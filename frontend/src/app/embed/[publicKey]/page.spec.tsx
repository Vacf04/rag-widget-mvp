import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockGetEmbedConfig = vi.fn();

vi.mock('@/features/embed/services/get-embed-config', () => ({
  getEmbedConfig: (...args: unknown[]) => mockGetEmbedConfig(...args),
}));

vi.mock('@/features/embed/components/embed-chat', () => ({
  EmbedChat: ({
    publicKey,
    tenantName,
  }: {
    publicKey: string;
    tenantName: string;
  }) => (
    <div data-testid="embed-chat-mock">
      {tenantName} ({publicKey})
    </div>
  ),
}));

import EmbedPage from '@/app/embed/[publicKey]/page';

describe('EmbedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders EmbedChat with publicKey and tenantName when config succeeds', async () => {
    mockGetEmbedConfig.mockResolvedValueOnce({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        tenantName: 'Acme Corp',
        allowedOrigins: ['https://acme.com'],
      },
      meta: null,
    });

    const element = await EmbedPage({
      params: Promise.resolve({ publicKey: 'pk_acme' }),
    });
    render(element);

    expect(mockGetEmbedConfig).toHaveBeenCalledWith('pk_acme');
    expect(screen.getByTestId('embed-chat-mock')).toHaveTextContent(
      'Acme Corp (pk_acme)',
    );
  });

  it('renders unavailable state when tenant config is not found', async () => {
    mockGetEmbedConfig.mockResolvedValueOnce({
      success: false,
      status: 404,
      message: 'Widget não encontrado.',
      error: 'Not Found',
      data: null,
      meta: null,
    });

    const element = await EmbedPage({
      params: Promise.resolve({ publicKey: 'pk_unknown' }),
    });
    render(element);

    expect(mockGetEmbedConfig).toHaveBeenCalledWith('pk_unknown');
    expect(screen.getByText('Assistente indisponível.')).toBeInTheDocument();
    expect(screen.queryByTestId('embed-chat-mock')).not.toBeInTheDocument();
  });
});
