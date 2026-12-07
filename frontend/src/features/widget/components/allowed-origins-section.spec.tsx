import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AllowedOrigin } from '@/features/widget/types';
import { AllowedOriginsSection } from './allowed-origins-section';

const { addAllowedOriginActionMock, deleteAllowedOriginActionMock } =
  vi.hoisted(() => ({
    addAllowedOriginActionMock: vi.fn(),
    deleteAllowedOriginActionMock: vi.fn(),
  }));

vi.mock('@/features/widget/actions/add-allowed-origin-action', () => ({
  addAllowedOriginAction: addAllowedOriginActionMock,
}));

vi.mock('@/features/widget/actions/delete-allowed-origin-action', () => ({
  deleteAllowedOriginAction: deleteAllowedOriginActionMock,
}));

const existingOrigin: AllowedOrigin = {
  id: 'orig-old',
  origin: 'https://antigo.com',
  createdAt: '2026-12-06T10:00:00.000Z',
};

describe('AllowedOriginsSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays empty state message when no origins are registered', () => {
    render(<AllowedOriginsSection initialOrigins={[]} />);

    expect(
      screen.getByText(
        'Nenhum domínio cadastrado. Adicione pelo menos um domínio para liberar o widget no seu site.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('0/20')).toBeInTheDocument();
  });

  it('adds a valid origin, clears input, shows success message and prepends it', async () => {
    addAllowedOriginActionMock.mockResolvedValue({
      success: true,
      message: 'Domínio adicionado com sucesso.',
      error: null,
      data: {
        id: 'orig-new',
        origin: 'https://novo.com',
        createdAt: '2026-12-07T12:00:00.000Z',
      },
    });

    render(<AllowedOriginsSection initialOrigins={[existingOrigin]} />);

    const input = screen.getByLabelText('Domínio permitido');
    fireEvent.change(input, { target: { value: 'HTTPS://Novo.COM/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar domínio' }));

    expect(
      await screen.findByText('Domínio adicionado com sucesso.'),
    ).toBeInTheDocument();
    expect(input).toHaveValue('');

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('https://novo.com');
    expect(items[1]).toHaveTextContent('https://antigo.com');
    expect(screen.getByText('2/20')).toBeInTheDocument();
  });

  it('removes origin after dialog confirmation and shows success message', async () => {
    deleteAllowedOriginActionMock.mockResolvedValue({
      success: true,
      message: 'Domínio removido com sucesso.',
      error: null,
      data: { deleted: true },
    });

    render(<AllowedOriginsSection initialOrigins={[existingOrigin]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(
      screen.getByText('Domínio removido com sucesso.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('https://antigo.com')).not.toBeInTheDocument();
    expect(
      screen.getByText(
        'Nenhum domínio cadastrado. Adicione pelo menos um domínio para liberar o widget no seu site.',
      ),
    ).toBeInTheDocument();
  });

  it('keeps origin unchanged when canceling removal dialog', async () => {
    render(<AllowedOriginsSection initialOrigins={[existingOrigin]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    expect(screen.getByText('https://antigo.com')).toBeInTheDocument();
    expect(
      screen.queryByText('Domínio removido com sucesso.'),
    ).not.toBeInTheDocument();
  });
});
