import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AllowedOrigin } from '@/features/widget/types';
import { DeleteOriginDialog } from './delete-origin-dialog';

const { deleteAllowedOriginActionMock } = vi.hoisted(() => ({
  deleteAllowedOriginActionMock: vi.fn(),
}));

vi.mock('@/features/widget/actions/delete-allowed-origin-action', () => ({
  deleteAllowedOriginAction: deleteAllowedOriginActionMock,
}));

const sampleOrigin: AllowedOrigin = {
  id: 'origin-1',
  origin: 'https://loja.exemplo.com',
  createdAt: '2026-12-07T12:00:00.000Z',
};

describe('DeleteOriginDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays origin and warning that removing blocks the widget', async () => {
    render(<DeleteOriginDialog origin={sampleOrigin} onDeleted={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Remover domínio?')).toBeInTheDocument();
    expect(
      within(dialog).getByText('https://loja.exemplo.com'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText(/bloquear o widget nesse domínio/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Cancelar' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Remover' }),
    ).toBeInTheDocument();
  });

  it('closes dialog without deleting when canceled', async () => {
    const onDeleted = vi.fn();
    render(<DeleteOriginDialog origin={sampleOrigin} onDeleted={onDeleted} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteAllowedOriginActionMock).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it('deletes origin, invokes onDeleted and closes on confirm', async () => {
    deleteAllowedOriginActionMock.mockResolvedValue({
      success: true,
      message: 'Domínio removido com sucesso.',
      error: null,
      data: { deleted: true },
    });

    const onDeleted = vi.fn();
    render(<DeleteOriginDialog origin={sampleOrigin} onDeleted={onDeleted} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover' }));

    await waitFor(() => {
      expect(deleteAllowedOriginActionMock).toHaveBeenCalledWith('origin-1');
      expect(onDeleted).toHaveBeenCalledWith('origin-1');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('keeps dialog open and shows error message on failure', async () => {
    deleteAllowedOriginActionMock.mockResolvedValue({
      success: false,
      message: 'Origem não encontrada.',
      error: 'Origem não encontrada.',
      data: null,
    });

    const onDeleted = vi.fn();
    render(<DeleteOriginDialog origin={sampleOrigin} onDeleted={onDeleted} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Origem não encontrada.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onDeleted).not.toHaveBeenCalled();
  });
});
