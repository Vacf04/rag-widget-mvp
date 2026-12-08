import { AlertCircle } from 'lucide-react';
import { EmbedChat } from '@/features/embed/components/embed-chat';
import { getEmbedConfig } from '@/features/embed/services/get-embed-config';

export interface EmbedPageProps {
  params: Promise<{ publicKey: string }>;
}

export default async function EmbedPage({ params }: EmbedPageProps) {
  const { publicKey } = await params;
  const response = await getEmbedConfig(publicKey);

  if (!response.success || !response.data) {
    return (
      <main className="flex h-dvh w-full items-center justify-center bg-background p-6 text-foreground">
        <div className="flex max-w-xs flex-col items-center gap-2 rounded-lg border border-border bg-card p-6 text-center shadow-sm">
          <AlertCircle className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            Assistente indisponível.
          </p>
        </div>
      </main>
    );
  }

  return (
    <EmbedChat publicKey={publicKey} tenantName={response.data.tenantName} />
  );
}
