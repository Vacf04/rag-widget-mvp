import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { AccountForm } from '@/features/auth/components/account-form';
import { DeleteAccountDialog } from '@/features/auth/components/delete-account-dialog';
import { getCurrentTenant } from '@/features/auth/utils/session';

export default async function AccountPage() {
  const tenant = await getCurrentTenant();

  if (!tenant) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Meus dados
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie as informações da sua empresa e a segurança da sua conta.
          </p>
        </div>

        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href="/">
            <ArrowLeft className="size-4" />
            Voltar ao painel
          </Link>
        </Button>
      </div>

      <AccountForm initialName={tenant.name} initialEmail={tenant.email} />
      <DeleteAccountDialog />
    </div>
  );
}
