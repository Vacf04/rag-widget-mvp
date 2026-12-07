'use client';

import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { deleteAllowedOriginAction } from '@/features/widget/actions/delete-allowed-origin-action';
import type { AllowedOrigin } from '@/features/widget/types';

interface DeleteOriginDialogProps {
  origin: AllowedOrigin;
  onDeleted: (id: string) => void;
}

export function DeleteOriginDialog({
  origin,
  onDeleted,
}: DeleteOriginDialogProps) {
  const [open, setOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleOpenChange = (nextOpen: boolean) => {
    if (isPending) {
      return;
    }

    setOpen(nextOpen);

    if (!nextOpen) {
      setErrorMessage(null);
    }
  };

  const handleConfirmDelete = () => {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await deleteAllowedOriginAction(origin.id);

      if (!result.success) {
        const fallback =
          typeof result.error === 'string'
            ? result.error
            : 'Não foi possível remover o domínio.';
        setErrorMessage(result.message || fallback);
        return;
      }

      onDeleted(origin.id);
      setOpen(false);
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button type="button" variant="destructive" size="sm">
          <Trash2 className="size-4" />
          Remover
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remover domínio?</DialogTitle>
          <DialogDescription>
            Remover{' '}
            <span className="font-medium text-foreground">{origin.origin}</span>{' '}
            vai bloquear o widget nesse domínio até que ele seja adicionado
            novamente.
          </DialogDescription>
        </DialogHeader>

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isPending}>
              Cancelar
            </Button>
          </DialogClose>

          <Button
            type="button"
            variant="destructive"
            disabled={isPending}
            onClick={handleConfirmDelete}
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Removendo...
              </>
            ) : (
              'Remover'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
