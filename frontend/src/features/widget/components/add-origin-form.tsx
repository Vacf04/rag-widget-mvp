'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Loader2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { addAllowedOriginAction } from '@/features/widget/actions/add-allowed-origin-action';
import {
  allowedOriginSchema,
  type AllowedOriginFormValues,
} from '@/features/widget/schemas/allowed-origin-schema';
import type { AllowedOrigin } from '@/features/widget/types';

interface AddOriginFormProps {
  onAdded: (origin: AllowedOrigin) => void;
}

export function AddOriginForm({ onAdded }: AddOriginFormProps) {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AllowedOriginFormValues>({
    resolver: zodResolver(allowedOriginSchema),
    mode: 'onTouched',
    defaultValues: {
      origin: '',
    },
  });

  const onSubmit = async (values: AllowedOriginFormValues) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const result = await addAllowedOriginAction(values);

    if (!result.success || !result.data) {
      const fallback =
        typeof result.error === 'string'
          ? result.error
          : 'Não foi possível adicionar o domínio.';
      setErrorMessage(result.message || fallback);
      return;
    }

    reset({ origin: '' });
    onAdded(result.data);
    setSuccessMessage('Domínio adicionado com sucesso.');
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="space-y-2">
        <Label htmlFor="allowed-origin-input">Domínio permitido</Label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="allowed-origin-input"
            type="url"
            placeholder="https://seusite.com"
            disabled={isSubmitting}
            aria-invalid={errors.origin ? 'true' : 'false'}
            {...register('origin')}
          />
          <Button type="submit" disabled={isSubmitting} className="shrink-0">
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Adicionando...
              </>
            ) : (
              <>
                <Plus className="size-4" />
                Adicionar domínio
              </>
            )}
          </Button>
        </div>
        {errors.origin?.message ? (
          <p className="text-sm text-destructive">{errors.origin.message}</p>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-primary"
        >
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      ) : null}
    </form>
  );
}
