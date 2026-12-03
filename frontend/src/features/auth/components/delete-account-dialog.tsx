'use client';

import { AlertCircle, Loader2, Trash2 } from 'lucide-react';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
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
import { deleteAccountAction } from '@/features/auth/actions/delete-account-action';

export function DeleteAccountDialog() {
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
      const result = await deleteAccountAction();

      if (result && !result.success) {
        const fallback =
          typeof result.error === 'string'
            ? result.error
            : 'Não foi possível excluir a conta.';
        setErrorMessage(result.message || fallback);
      }
    });
  };

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="text-xl text-destructive">
          Zona de perigo
        </CardTitle>
        <CardDescription>
          Ao excluir sua conta, todos os dados da empresa, documentos e
          conversas serão removidos permanentemente.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="destructive"
              className="w-full sm:w-auto"
            >
              <Trash2 className="size-4" />
              Excluir conta
            </Button>
          </DialogTrigger>

          <DialogContent>
            <DialogHeader>
              <DialogTitle>Tem certeza? Essa ação é irreversível</DialogTitle>
              <DialogDescription>
                Sua empresa e todos os dados vinculados serão removidos
                permanentemente e sua sessão será encerrada.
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
                    Excluindo...
                  </>
                ) : (
                  'Excluir conta'
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
