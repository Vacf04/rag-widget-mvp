'use server';

import { redirect } from 'next/navigation';
import { clearAuthCookie } from '@/features/auth/utils/auth-cookies';

export async function logoutAction(): Promise<never> {
  await clearAuthCookie();
  redirect('/login');
}
