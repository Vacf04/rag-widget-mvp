import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RegisterForm } from './register-form';

const { registerActionMock } = vi.hoisted(() => ({
  registerActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/register-action', () => ({
  registerAction: registerActionMock,
}));

describe('RegisterForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates fields onTouched on blur without submitting', async () => {
    render(<RegisterForm />);

    const nameInput = screen.getByLabelText('Nome da empresa');
    const emailInput = screen.getByLabelText('E-mail');
    const passwordInput = screen.getByLabelText('Senha');
    const confirmPasswordInput = screen.getByLabelText('Confirmar senha');

    fireEvent.focus(nameInput);
    fireEvent.blur(nameInput);
    expect(
      await screen.findByText('Nome da empresa é obrigatório'),
    ).toBeInTheDocument();

    fireEvent.change(emailInput, { target: { value: 'invalido' } });
    fireEvent.blur(emailInput);
    expect(
      await screen.findByText('Informe um e-mail válido'),
    ).toBeInTheDocument();

    fireEvent.change(passwordInput, { target: { value: '1234567' } });
    fireEvent.blur(passwordInput);
    expect(
      await screen.findByText('A senha deve ter no mínimo 8 caracteres'),
    ).toBeInTheDocument();

    fireEvent.change(passwordInput, { target: { value: 'SenhaForte123' } });
    fireEvent.change(confirmPasswordInput, {
      target: { value: 'OutraSenha123' },
    });
    fireEvent.blur(confirmPasswordInput);
    expect(
      await screen.findByText('As senhas não coincidem'),
    ).toBeInTheDocument();

    expect(registerActionMock).not.toHaveBeenCalled();
  });

  it('disables submit button and shows loading state while submitting', async () => {
    let resolveAction:
      | ((value: { success: boolean; message: string }) => void)
      | undefined;
    registerActionMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );

    render(<RegisterForm />);

    fireEvent.change(screen.getByLabelText('Nome da empresa'), {
      target: { value: 'Acme Ltda' },
    });
    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'contato@acme.com' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), {
      target: { value: 'SenhaForte123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const submittingButton = await screen.findByRole('button', {
      name: /Criando conta.../i,
    });
    expect(submittingButton).toBeDisabled();

    resolveAction?.({ success: false, message: 'E-mail já cadastrado' });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Criar conta' }),
      ).not.toBeDisabled();
    });
  });

  it('displays server error banner when registerAction fails', async () => {
    registerActionMock.mockResolvedValue({
      success: false,
      message: 'E-mail já cadastrado',
    });

    render(<RegisterForm />);

    fireEvent.change(screen.getByLabelText('Nome da empresa'), {
      target: { value: 'Acme Ltda' },
    });
    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'contato@acme.com' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaForte123' },
    });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), {
      target: { value: 'SenhaForte123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('E-mail já cadastrado');
    expect(registerActionMock).toHaveBeenCalledWith({
      name: 'Acme Ltda',
      email: 'contato@acme.com',
      password: 'SenhaForte123',
      confirmPassword: 'SenhaForte123',
    });
  });

  it('renders link to /login', () => {
    render(<RegisterForm />);

    const loginLink = screen.getByRole('link', { name: 'Entrar' });
    expect(loginLink).toHaveAttribute('href', '/login');
  });
});
