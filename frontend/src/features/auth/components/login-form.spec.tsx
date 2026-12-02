import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginForm } from './login-form';

const { loginActionMock } = vi.hoisted(() => ({
  loginActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/login-action', () => ({
  loginAction: loginActionMock,
}));

describe('LoginForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('validates fields onTouched on blur without submitting', async () => {
    render(<LoginForm />);

    const emailInput = screen.getByLabelText('E-mail');
    const passwordInput = screen.getByLabelText('Senha');

    fireEvent.change(emailInput, { target: { value: 'email-invalido' } });
    fireEvent.blur(emailInput);

    expect(
      await screen.findByText('Informe um e-mail válido'),
    ).toBeInTheDocument();

    fireEvent.focus(passwordInput);
    fireEvent.blur(passwordInput);

    expect(
      await screen.findByText('Senha é obrigatória'),
    ).toBeInTheDocument();
    expect(loginActionMock).not.toHaveBeenCalled();
  });

  it('disables submit button and shows loading state while submitting', async () => {
    let resolveAction: ((value: { success: boolean; message: string }) => void) | undefined;
    loginActionMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveAction = resolve;
        }),
    );

    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'empresa@exemplo.com' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'SenhaForte123' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const submittingButton = await screen.findByRole('button', {
      name: /Entrando.../i,
    });
    expect(submittingButton).toBeDisabled();

    resolveAction?.({ success: false, message: 'Credenciais inválidas' });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Entrar' }),
      ).not.toBeDisabled();
    });
  });

  it('displays server error banner when loginAction fails', async () => {
    loginActionMock.mockResolvedValue({
      success: false,
      message: 'Credenciais inválidas',
    });

    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText('E-mail'), {
      target: { value: 'empresa@exemplo.com' },
    });
    fireEvent.change(screen.getByLabelText('Senha'), {
      target: { value: 'senha-errada' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Credenciais inválidas');
    expect(loginActionMock).toHaveBeenCalledWith({
      email: 'empresa@exemplo.com',
      password: 'senha-errada',
    });
  });

  it('renders link to /register', () => {
    render(<LoginForm />);

    const registerLink = screen.getByRole('link', { name: 'Criar conta' });
    expect(registerLink).toHaveAttribute('href', '/register');
  });
});
