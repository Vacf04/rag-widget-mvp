import { redirect } from 'next/navigation';
import { PageBreadcrumb } from '@/components/layout/page-breadcrumb';
import { AccountForm } from '@/features/auth/components/account-form';
import { DeleteAccountDialog } from '@/features/auth/components/delete-account-dialog';
import { getCurrentTenant } from '@/features/auth/services/get-current-tenant';

export default async function AccountPage() {
  const tenant = await getCurrentTenant();

  if (!tenant) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <PageBreadcrumb
          items={[{ label: 'Painel', href: '/' }, { label: 'Meus dados' }]}
        />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Meus dados
          </h1>
          <p className="text-sm text-muted-foreground">
            Gerencie as informações da sua empresa e a segurança da sua conta.
          </p>
        </div>
      </div>

      <AccountForm />
      <DeleteAccountDialog />
    </div>
  );
}
