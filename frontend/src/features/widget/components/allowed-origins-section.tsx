'use client';

import { CheckCircle2, Globe } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { AddOriginForm } from '@/features/widget/components/add-origin-form';
import { DeleteOriginDialog } from '@/features/widget/components/delete-origin-dialog';
import type { AllowedOrigin } from '@/features/widget/types';
import { MAX_ALLOWED_ORIGINS } from '@/features/widget/utils/widget-snippet';

interface AllowedOriginsSectionProps {
  initialOrigins: AllowedOrigin[];
}

export function AllowedOriginsSection({
  initialOrigins,
}: AllowedOriginsSectionProps) {
  const [origins, setOrigins] = useState<AllowedOrigin[]>(initialOrigins);
  const [removalMessage, setRemovalMessage] = useState<string | null>(null);

  const handleAdded = (origin: AllowedOrigin) => {
    setRemovalMessage(null);
    setOrigins((prev) => [origin, ...prev]);
  };

  const handleDeleted = (id: string) => {
    setOrigins((prev) => prev.filter((item) => item.id !== id));
    setRemovalMessage('Domínio removido com sucesso.');
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="size-5 text-primary" />
            <CardTitle>Domínios permitidos</CardTitle>
          </div>
          <Badge variant="secondary">
            {origins.length}/{MAX_ALLOWED_ORIGINS}
          </Badge>
        </div>
        <CardDescription>
          Cadastre os endereços exatos (http ou https) autorizados a incorporar
          e consultar o seu widget.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <AddOriginForm onAdded={handleAdded} />

        {removalMessage ? (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-primary"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            <span>{removalMessage}</span>
          </div>
        ) : null}

        {origins.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-muted/40 p-6 text-center text-sm text-muted-foreground">
            Nenhum domínio cadastrado. Adicione pelo menos um domínio para
            liberar o widget no seu site.
          </div>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {origins.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <span className="min-w-0 truncate font-mono text-sm text-foreground">
                  {item.origin}
                </span>
                <DeleteOriginDialog origin={item} onDeleted={handleDeleted} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
