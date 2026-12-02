import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
}));

const mockRedirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT:${path}`);
});

vi.mock('next/navigation', () => ({
  redirect: (path: string) => mockRedirect(path),
}));

import { logoutAction } from '@/features/auth/actions/logout-action';

describe('logoutAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('clears access_token cookie and redirects to /login', async () => {
    await expect(logoutAction()).rejects.toThrow('NEXT_REDIRECT:/login');

    expect(mockCookieStore.delete).toHaveBeenCalledWith('access_token');
    expect(mockRedirect).toHaveBeenCalledWith('/login');
  });
});
