import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountForm } from './account-form';

const { updateAccountActionMock } = vi.hoisted(() => ({
  updateAccountActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/update-account-action', () => ({
  updateAccountAction: updateAccountActionMock,
}));

describe('AccountForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('pre-fills tenant data and submits updates with success feedback', async () => {
    updateAccountActionMock.mockResolvedValue({
      success: true,
      message: 'Dados atualizados com sucesso.',
      data: {
        id: 'tenant-1',
        name: 'Acme Atualizada',
        email: 'novo@acme.com',
        publicKey: 'pk_123',
        createdAt: '2026-12-02T00:00:00.000Z',
      },
    });

    render(
      <AccountForm initialName="Acme Ltda" initialEmail="contato@acme.com" />,
    );

    const nameInput = screen.getByLabelText('Nome da empresa');
    const emailInput = screen.getByLabelText('E-mail');

    expect(nameInput).toHaveValue('Acme Ltda');
    expect(emailInput).toHaveValue('contato@acme.com');

    fireEvent.change(nameInput, { target: { value: 'Acme Atualizada' } });
    fireEvent.change(emailInput, { target: { value: 'novo@acme.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Dados atualizados com sucesso.');
    expect(updateAccountActionMock).toHaveBeenCalledWith({
      name: 'Acme Atualizada',
      email: 'novo@acme.com',
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    });
  });

  it('validates fields onTouched on blur without submitting', async () => {
    render(
      <AccountForm initialName="Acme Ltda" initialEmail="contato@acme.com" />,
    );

    const emailInput = screen.getByLabelText('E-mail');
    fireEvent.change(emailInput, { target: { value: 'email-invalido' } });
    fireEvent.blur(emailInput);

    expect(
      await screen.findByText('Informe um e-mail válido'),
    ).toBeInTheDocument();
    expect(updateAccountActionMock).not.toHaveBeenCalled();
  });

  it('displays error banner when updateAccountAction fails', async () => {
    updateAccountActionMock.mockResolvedValue({
      success: false,
      message: 'Senha atual incorreta',
    });

    render(
      <AccountForm initialName="Acme Ltda" initialEmail="contato@acme.com" />,
    );

    fireEvent.change(screen.getByLabelText('Senha atual'), {
      target: { value: 'SenhaErrada1' },
    });
    fireEvent.change(screen.getByLabelText('Nova senha'), {
      target: { value: 'NovaSenha123' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar nova senha'), {
      target: { value: 'NovaSenha123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Senha atual incorreta');
  });
});
