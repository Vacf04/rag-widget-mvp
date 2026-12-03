import { MessageSquare } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { getCurrentTenant } from '@/features/auth/services/get-current-tenant';

interface AuthLayoutProps {
  children: ReactNode;
}

export default async function AuthLayout({ children }: AuthLayoutProps) {
  const tenant = await getCurrentTenant();

  if (tenant) {
    redirect('/');
  }

  return (
    <div className="flex min-h-screen flex-1 flex-col items-center justify-center bg-background px-4 py-8">
      <div className="mb-6 flex items-center gap-2">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <MessageSquare className="size-5" />
        </span>
        <span className="text-xl font-semibold tracking-tight text-foreground">
          RAG Widget
        </span>
      </div>
      {children}
    </div>
  );
}
