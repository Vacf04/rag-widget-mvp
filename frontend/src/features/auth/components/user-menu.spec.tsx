import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/contexts/auth-context';
import { UserMenu } from './user-menu';

const { logoutActionMock } = vi.hoisted(() => ({
  logoutActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/logout-action', () => ({
  logoutAction: logoutActionMock,
}));

const mockTenant = {
  id: 'tenant-1',
  name: 'Acme Ltda',
  email: 'contato@acme.com',
  publicKey: 'pk_123456',
  createdAt: '2026-12-02T00:00:00.000Z',
};

function openDropdownMenu(trigger: HTMLElement) {
  fireEvent.pointerDown(trigger, {
    button: 0,
    ctrlKey: false,
    pointerType: 'mouse',
  });
}

describe('UserMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('displays tenant name and email from AuthContext on the menu trigger', () => {
    render(
      <AuthProvider initialTenant={mockTenant}>
        <UserMenu />
      </AuthProvider>,
    );

    expect(screen.getByText('Acme Ltda')).toBeInTheDocument();
    expect(screen.getByText('contato@acme.com')).toBeInTheDocument();
  });

  it('renders Meus dados link and invokes logoutAction on Sair', async () => {
    logoutActionMock.mockResolvedValue(undefined);

    render(
      <AuthProvider initialTenant={mockTenant}>
        <UserMenu />
      </AuthProvider>,
    );

    const trigger = screen.getByRole('button');
    openDropdownMenu(trigger);

    const accountLink = await screen.findByRole('menuitem', {
      name: 'Meus dados',
    });
    expect(accountLink).toHaveAttribute('href', '/account');

    const logoutItem = screen.getByRole('menuitem', { name: 'Sair' });
    fireEvent.click(logoutItem);

    await waitFor(() => {
      expect(logoutActionMock).toHaveBeenCalledTimes(1);
    });
  });
});
