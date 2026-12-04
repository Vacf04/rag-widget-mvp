'use client';

import { Loader2, RotateCcw } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { reprocessDocumentAction } from '@/features/documents/actions/reprocess-document-action';

interface ReprocessDocumentButtonProps {
  documentId: string;
}

export function ReprocessDocumentButton({
  documentId,
}: ReprocessDocumentButtonProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleClick = () => {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await reprocessDocumentAction(documentId);

      if (!result.success) {
        const fallback =
          typeof result.error === 'string'
            ? result.error
            : 'Não foi possível reprocessar o documento.';
        setErrorMessage(result.message || fallback);
      }
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={isPending}
        onClick={handleClick}
      >
        {isPending ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Reprocessando...
          </>
        ) : (
          <>
            <RotateCcw className="size-4" />
            Reprocessar
          </>
        )}
      </Button>
      {errorMessage ? (
        <p role="alert" className="text-xs text-destructive">
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
