'use client';

import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';

export interface EmbedChatHeaderProps {
  tenantName: string;
}

export function EmbedChatHeader({ tenantName }: EmbedChatHeaderProps) {
  function handleClose() {
    window.parent.postMessage({ type: 'rag-widget:close' }, '*');
  }

  return (
    <header className="flex shrink-0 items-center justify-between gap-2 bg-primary px-4 py-3 text-primary-foreground">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{tenantName}</p>
        <p className="truncate text-xs opacity-90">
          Respostas baseadas nos seus documentos
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Fechar chat"
        className="size-8 shrink-0 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
        onClick={handleClose}
      >
        <X className="size-4" />
      </Button>
    </header>
  );
}
