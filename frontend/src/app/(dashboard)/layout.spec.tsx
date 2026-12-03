import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AuthLayout from '@/app/(auth)/layout';
import DashboardLayout from './layout';

const { getCurrentTenantMock, redirectMock } = vi.hoisted(() => ({
  getCurrentTenantMock: vi.fn(),
  redirectMock: vi.fn((path: string) => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock('next/navigation', () => ({
  redirect: redirectMock,
  usePathname: () => '/',
}));

vi.mock('@/features/auth/services/get-current-tenant', () => ({
  getCurrentTenant: getCurrentTenantMock,
}));

vi.mock('@/features/auth/actions/logout-action', () => ({
  logoutAction: vi.fn(),
}));

describe('Route protection layouts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('redirects unauthenticated visitor on dashboard to /login', async () => {
    getCurrentTenantMock.mockResolvedValue(null);

    await expect(
      DashboardLayout({ children: <div>Dashboard</div> }),
    ).rejects.toThrow('NEXT_REDIRECT:/login');

    expect(redirectMock).toHaveBeenCalledWith('/login');
  });

  it('renders dashboard header with UserMenu when tenant is authenticated', async () => {
    getCurrentTenantMock.mockResolvedValue({
      id: 'tenant-1',
      name: 'Acme Ltda',
      email: 'contato@acme.com',
      publicKey: 'pk_1234567890abcdef',
      createdAt: '2026-12-02T00:00:00.000Z',
    });

    const element = await DashboardLayout({
      children: <div>Conteúdo protegido</div>,
    });

    render(element);

    expect(screen.getByText('Acme Ltda')).toBeInTheDocument();
    expect(screen.getByText('contato@acme.com')).toBeInTheDocument();
    expect(screen.getByText('Conteúdo protegido')).toBeInTheDocument();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it('redirects authenticated tenant on auth layout to /', async () => {
    getCurrentTenantMock.mockResolvedValue({
      id: 'tenant-1',
      name: 'Acme Ltda',
      email: 'contato@acme.com',
      publicKey: 'pk_1234567890abcdef',
      createdAt: '2026-12-02T00:00:00.000Z',
    });

    await expect(
      AuthLayout({ children: <div>Login</div> }),
    ).rejects.toThrow('NEXT_REDIRECT:/');

    expect(redirectMock).toHaveBeenCalledWith('/');
  });

  it('renders auth layout children when visitor is unauthenticated', async () => {
    getCurrentTenantMock.mockResolvedValue(null);

    const element = await AuthLayout({
      children: <div>Formulário de login</div>,
    });

    render(element);

    expect(screen.getByText('Formulário de login')).toBeInTheDocument();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
