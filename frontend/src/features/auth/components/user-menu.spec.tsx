import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserMenu } from './user-menu';

const { logoutActionMock } = vi.hoisted(() => ({
  logoutActionMock: vi.fn(),
}));

vi.mock('@/features/auth/actions/logout-action', () => ({
  logoutAction: logoutActionMock,
}));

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

  it('displays tenant name and email on the menu trigger', () => {
    render(<UserMenu name="Acme Ltda" email="contato@acme.com" />);

    expect(screen.getByText('Acme Ltda')).toBeInTheDocument();
    expect(screen.getByText('contato@acme.com')).toBeInTheDocument();
  });

  it('renders Meus dados link and invokes logoutAction on Sair', async () => {
    logoutActionMock.mockResolvedValue(undefined);

    render(<UserMenu name="Acme Ltda" email="contato@acme.com" />);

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
