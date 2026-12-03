import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './auth-context';

const initialTenant = {
  id: 'tenant-1',
  name: 'Acme Ltda',
  email: 'contato@acme.com',
  publicKey: 'pk_123456',
  createdAt: '2026-12-02T00:00:00.000Z',
};

function AuthConsumer() {
  const { tenant, setTenant } = useAuth();

  return (
    <div>
      <span>{tenant.name}</span>
      <span>{tenant.email}</span>
      <button
        type="button"
        onClick={() =>
          setTenant({
            ...tenant,
            name: 'Acme Atualizada',
          })
        }
      >
        Atualizar
      </button>
    </div>
  );
}

describe('AuthContext', () => {
  it('provides tenant data and allows updating state via setTenant', () => {
    render(
      <AuthProvider initialTenant={initialTenant}>
        <AuthConsumer />
      </AuthProvider>,
    );

    expect(screen.getByText('Acme Ltda')).toBeInTheDocument();
    expect(screen.getByText('contato@acme.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));

    expect(screen.getByText('Acme Atualizada')).toBeInTheDocument();
  });

  it('throws when useAuth is called outside AuthProvider', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<AuthConsumer />)).toThrow(
      'useAuth deve ser utilizado dentro de um AuthProvider',
    );

    consoleSpy.mockRestore();
  });
});
