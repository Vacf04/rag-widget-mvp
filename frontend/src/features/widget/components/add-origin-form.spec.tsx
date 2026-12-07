import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AllowedOrigin } from '@/features/widget/types';
import type { ActionResponse } from '@/types/api';
import { AddOriginForm } from './add-origin-form';

const { addAllowedOriginActionMock } = vi.hoisted(() => ({
  addAllowedOriginActionMock: vi.fn(),
}));

vi.mock('@/features/widget/actions/add-allowed-origin-action', () => ({
  addAllowedOriginAction: addAllowedOriginActionMock,
}));

describe('AddOriginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows validation error and skips action for invalid origin', async () => {
    const onAdded = vi.fn();
    render(<AddOriginForm onAdded={onAdded} />);

    const input = screen.getByLabelText('Domínio permitido');
    fireEvent.change(input, { target: { value: 'https://example.com/contato' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar domínio' }));

    expect(
      await screen.findByText(
        'Informe uma origem válida (ex: https://seusite.com).',
      ),
    ).toBeInTheDocument();
    expect(addAllowedOriginActionMock).not.toHaveBeenCalled();
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('disables submit button and shows Adicionando... while submitting', async () => {
    let resolveAction!: (value: ActionResponse<AllowedOrigin>) => void;
    addAllowedOriginActionMock.mockReturnValue(
      new Promise<ActionResponse<AllowedOrigin>>((resolve) => {
        resolveAction = resolve;
      }),
    );

    const onAdded = vi.fn();
    render(<AddOriginForm onAdded={onAdded} />);

    fireEvent.change(screen.getByLabelText('Domínio permitido'), {
      target: { value: 'https://meusite.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar domínio' }));

    const pendingButton = await screen.findByRole('button', {
      name: 'Adicionando...',
    });
    expect(pendingButton).toBeDisabled();

    resolveAction({
      success: true,
      message: 'Domínio adicionado com sucesso.',
      error: null,
      data: {
        id: 'orig-1',
        origin: 'https://meusite.com',
        createdAt: '2026-12-07T12:00:00.000Z',
      },
    });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Adicionar domínio' }),
      ).not.toBeDisabled();
    });
  });

  it('keeps typed value and shows backend error when action fails', async () => {
    addAllowedOriginActionMock.mockResolvedValue({
      success: false,
      message: 'Este domínio já está cadastrado.',
      error: 'Este domínio já está cadastrado.',
      data: null,
    });

    const onAdded = vi.fn();
    render(<AddOriginForm onAdded={onAdded} />);

    const input = screen.getByLabelText('Domínio permitido');
    fireEvent.change(input, { target: { value: 'https://duplicado.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar domínio' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Este domínio já está cadastrado.');
    expect(input).toHaveValue('https://duplicado.com');
    expect(onAdded).not.toHaveBeenCalled();
  });

  it('clears input, calls onAdded and shows success message on valid submit', async () => {
    const createdOrigin: AllowedOrigin = {
      id: 'orig-2',
      origin: 'https://loja.com',
      createdAt: '2026-12-07T12:05:00.000Z',
    };

    addAllowedOriginActionMock.mockResolvedValue({
      success: true,
      message: 'Domínio adicionado com sucesso.',
      error: null,
      data: createdOrigin,
    });

    const onAdded = vi.fn();
    render(<AddOriginForm onAdded={onAdded} />);

    const input = screen.getByLabelText('Domínio permitido');
    fireEvent.change(input, { target: { value: 'HTTPS://Loja.COM/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar domínio' }));

    expect(
      await screen.findByText('Domínio adicionado com sucesso.'),
    ).toBeInTheDocument();
    expect(onAdded).toHaveBeenCalledWith(createdOrigin);
    expect(input).toHaveValue('');
  });
});
