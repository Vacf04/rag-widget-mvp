import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { DashboardShell } from '@/components/layout/dashboard-shell';
import { AuthProvider } from '@/features/auth/contexts/auth-context';
import { getCurrentTenant } from '@/features/auth/services/get-current-tenant';

interface DashboardLayoutProps {
  children: ReactNode;
}

export default async function DashboardLayout({
  children,
}: DashboardLayoutProps) {
  const tenant = await getCurrentTenant();

  if (!tenant) {
    redirect('/login');
  }

  return (
    <AuthProvider initialTenant={tenant}>
      <DashboardShell>{children}</DashboardShell>
    </AuthProvider>
  );
}
