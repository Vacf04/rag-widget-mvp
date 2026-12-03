'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { updateAccountAction } from '@/features/auth/actions/update-account-action';
import { useAuth } from '@/features/auth/contexts/auth-context';
import {
  updateAccountSchema,
  type UpdateAccountFormValues,
} from '@/features/auth/schemas/auth-schemas';

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
}

export function AccountForm() {
  const { tenant, setTenant } = useAuth();
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UpdateAccountFormValues>({
    resolver: zodResolver(updateAccountSchema),
    mode: 'onTouched',
    defaultValues: {
      name: tenant.name,
      email: tenant.email,
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  const onSubmit = async (values: UpdateAccountFormValues) => {
    setFeedback(null);
    const result = await updateAccountAction(values);

    if (!result.success) {
      const fallback =
        typeof result.error === 'string'
          ? result.error
          : 'Não foi possível atualizar os dados.';
      setFeedback({ type: 'error', message: result.message || fallback });
      return;
    }

    if (result.data) {
      setTenant(result.data);
    }

    reset({
      name: result.data?.name ?? values.name,
      email: result.data?.email ?? values.email,
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    });

    setFeedback({ type: 'success', message: result.message });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Dados da conta</CardTitle>
        <CardDescription>
          Atualize as informações da sua empresa ou defina uma nova senha.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-6">
          {feedback ? (
            feedback.type === 'success' ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{feedback.message}</span>
              </div>
            ) : (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{feedback.message}</span>
              </div>
            )
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="account-name">Nome da empresa</Label>
              <Input
                id="account-name"
                type="text"
                autoComplete="organization"
                aria-invalid={Boolean(errors.name)}
                {...register('name')}
              />
              {errors.name ? (
                <p className="text-sm text-destructive">
                  {errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="account-email">E-mail</Label>
              <Input
                id="account-email"
                type="email"
                autoComplete="email"
                aria-invalid={Boolean(errors.email)}
                {...register('email')}
              />
              {errors.email ? (
                <p className="text-sm text-destructive">
                  {errors.email.message}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-4 border-t border-border pt-6">
            <div>
              <h4 className="text-sm font-medium text-foreground">
                Alterar senha (opcional)
              </h4>
              <p className="text-xs text-muted-foreground">
                Preencha os campos abaixo apenas se desejar alterar sua senha
                atual.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="account-current-password">Senha atual</Label>
              <Input
                id="account-current-password"
                type="password"
                autoComplete="current-password"
                placeholder="Digite sua senha atual"
                aria-invalid={Boolean(errors.currentPassword)}
                {...register('currentPassword')}
              />
              {errors.currentPassword ? (
                <p className="text-sm text-destructive">
                  {errors.currentPassword.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="account-new-password">Nova senha</Label>
                <Input
                  id="account-new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo 8 caracteres"
                  aria-invalid={Boolean(errors.newPassword)}
                  {...register('newPassword')}
                />
                {errors.newPassword ? (
                  <p className="text-sm text-destructive">
                    {errors.newPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="account-confirm-new-password">
                  Confirmar nova senha
                </Label>
                <Input
                  id="account-confirm-new-password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Repita a nova senha"
                  aria-invalid={Boolean(errors.confirmNewPassword)}
                  {...register('confirmNewPassword')}
                />
                {errors.confirmNewPassword ? (
                  <p className="text-sm text-destructive">
                    {errors.confirmNewPassword.message}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        </CardContent>

        <CardFooter className="justify-end">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Salvando...
              </>
            ) : (
              'Salvar alterações'
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
