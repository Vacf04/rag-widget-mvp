import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '@/features/auth/contexts/auth-context';
import { DashboardShell } from './dashboard-shell';

const { usePathnameMock } = vi.hoisted(() => ({
  usePathnameMock: vi.fn(() => '/account'),
}));

vi.mock('next/navigation', () => ({
  usePathname: usePathnameMock,
}));

vi.mock('@/features/auth/actions/logout-action', () => ({
  logoutAction: vi.fn(),
}));

const mockTenant = {
  id: 'tenant-1',
  name: 'Acme Ltda',
  email: 'contato@acme.com',
  publicKey: 'pk_123456',
  createdAt: '2026-12-02T00:00:00.000Z',
};

describe('DashboardShell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usePathnameMock.mockReturnValue('/account');
  });

  it('renders sidebar navigation, header title, user menu and children', () => {
    render(
      <AuthProvider initialTenant={mockTenant}>
        <DashboardShell>
          <div>Conteúdo principal</div>
        </DashboardShell>
      </AuthProvider>,
    );

    expect(screen.getByRole('navigation', { name: 'Navegação principal' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meus dados' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByText('Acme Ltda')).toBeInTheDocument();
    expect(screen.getByText('Conteúdo principal')).toBeInTheDocument();
  });

  it('toggles mobile sidebar open and closed', () => {
    render(
      <AuthProvider initialTenant={mockTenant}>
        <DashboardShell>
          <div>Conteúdo</div>
        </DashboardShell>
      </AuthProvider>,
    );

    const aside = screen.getByLabelText('Menu lateral');
    expect(aside.className).toContain('-translate-x-full');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    expect(aside.className).toContain('translate-x-0');

    fireEvent.click(screen.getByRole('button', { name: 'Fechar menu' }));
    expect(aside.className).toContain('-translate-x-full');
  });
});
