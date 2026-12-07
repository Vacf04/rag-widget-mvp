import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import WidgetPage from './page';

const { getWidgetConfigMock } = vi.hoisted(() => ({
  getWidgetConfigMock: vi.fn(),
}));

vi.mock('@/features/widget/services/get-widget-config', () => ({
  getWidgetConfig: getWidgetConfigMock,
}));

vi.mock('@/features/widget/actions/add-allowed-origin-action', () => ({
  addAllowedOriginAction: vi.fn(),
}));

vi.mock('@/features/widget/actions/delete-allowed-origin-action', () => ({
  deleteAllowedOriginAction: vi.fn(),
}));

describe('WidgetPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays error message when initial widget config fetch fails', async () => {
    getWidgetConfigMock.mockResolvedValue({
      success: false,
      status: 500,
      message: 'Não foi possível carregar as configurações do widget.',
      error: 'Erro interno.',
      data: null,
    });

    const element = await WidgetPage();
    render(element);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as configurações do widget.',
    );
    expect(screen.queryByLabelText('Chave pública')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Copiar código' }),
    ).not.toBeInTheDocument();
  });

  it('renders snippet card, allowed origins section and static preview card on success', async () => {
    getWidgetConfigMock.mockResolvedValue({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: {
        publicKey: 'pub_widget_123',
        allowedOrigins: [
          {
            id: 'orig-1',
            origin: 'https://meusite.com',
            createdAt: '2026-12-07T12:00:00.000Z',
          },
        ],
      },
    });

    const element = await WidgetPage();
    render(element);

    expect(screen.getByLabelText('Chave pública')).toHaveValue(
      'pub_widget_123',
    );
    expect(
      screen.getByText(
        '<script src="http://localhost:3000/widget.js" data-tenant-key="pub_widget_123" async></script>',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('https://meusite.com')).toBeInTheDocument();
    expect(screen.getByText('Pré-visualização')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ajuda' })).toBeInTheDocument();
  });
});
