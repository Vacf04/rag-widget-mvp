import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteAccountDialog } from './delete-account-dialog';

const { deleteAccountActionMock } = vi.hoisted(() => ({
  deleteAccountActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/delete-account-action', () => ({
  deleteAccountAction: deleteAccountActionMock,
}));

describe('DeleteAccountDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens confirmation dialog and calls deleteAccountAction on confirm', async () => {
    deleteAccountActionMock.mockResolvedValue(undefined);

    render(<DeleteAccountDialog />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));

    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('Tem certeza? Essa ação é irreversível'),
    ).toBeInTheDocument();

    const confirmButton = within(dialog).getByRole('button', {
      name: 'Excluir conta',
    });
    fireEvent.click(confirmButton);

    await waitFor(() => {
      expect(deleteAccountActionMock).toHaveBeenCalledTimes(1);
    });
  });

  it('closes dialog without calling deleteAccountAction when canceled', async () => {
    render(<DeleteAccountDialog />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteAccountActionMock).not.toHaveBeenCalled();
  });

  it('displays error message when deleteAccountAction returns failure', async () => {
    deleteAccountActionMock.mockResolvedValue({
      success: false,
      message: 'Não foi possível excluir a conta.',
    });

    render(<DeleteAccountDialog />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir conta' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Excluir conta' }),
    );

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível excluir a conta.');
  });
});
