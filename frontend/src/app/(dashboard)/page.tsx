import { Building2, KeyRound, Mail } from 'lucide-react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { getCurrentTenant } from '@/features/auth/utils/session';

export default async function DashboardPage() {
  const tenant = await getCurrentTenant();

  if (!tenant) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Visão geral
          </h1>
          <p className="text-sm text-muted-foreground">
            Dados da sua empresa e chave pública do widget.
          </p>
        </div>

        <Button asChild variant="outline" className="w-full sm:w-auto">
          <Link href="/account">Meus dados</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{tenant.name}</CardTitle>
          <CardDescription>
            Conta autenticada no painel do RAG Widget.
          </CardDescription>
        </CardHeader>

        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-md border border-border bg-muted/50 p-4">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Building2 className="size-3.5 text-primary" />
              <span>Empresa</span>
            </div>
            <p className="break-words text-sm font-medium text-foreground">
              {tenant.name}
            </p>
          </div>

          <div className="rounded-md border border-border bg-muted/50 p-4">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <Mail className="size-3.5 text-primary" />
              <span>E-mail</span>
            </div>
            <p className="break-all text-sm font-medium text-foreground">
              {tenant.email}
            </p>
          </div>

          <div className="rounded-md border border-border bg-muted/50 p-4 sm:col-span-2">
            <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <KeyRound className="size-3.5 text-primary" />
              <span>Chave pública (publicKey)</span>
            </div>
            <code className="block break-all font-mono text-sm text-foreground">
              {tenant.publicKey}
            </code>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
