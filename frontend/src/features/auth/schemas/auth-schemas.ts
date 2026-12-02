import { z } from 'zod';

const emailSchema = z
  .string()
  .trim()
  .min(1, 'E-mail é obrigatório')
  .max(255, 'E-mail deve ter no máximo 255 caracteres')
  .email('Informe um e-mail válido');

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Nome da empresa é obrigatório')
  .max(120, 'Nome da empresa deve ter no máximo 120 caracteres');

export const loginSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Senha é obrigatória')
    .max(128, 'Senha deve ter no máximo 128 caracteres'),
});

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: z
      .string()
      .min(8, 'A senha deve ter no mínimo 8 caracteres')
      .max(128, 'A senha deve ter no máximo 128 caracteres'),
    confirmPassword: z.string().min(1, 'Confirme sua senha'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'As senhas não coincidem',
    path: ['confirmPassword'],
  });

export const updateAccountSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    currentPassword: z
      .string()
      .max(128, 'Senha atual deve ter no máximo 128 caracteres')
      .optional()
      .default(''),
    newPassword: z
      .string()
      .max(128, 'Nova senha deve ter no máximo 128 caracteres')
      .optional()
      .default(''),
    confirmNewPassword: z
      .string()
      .max(128, 'Confirmação de senha deve ter no máximo 128 caracteres')
      .optional()
      .default(''),
  })
  .superRefine((data, ctx) => {
    const hasNewPassword = data.newPassword.length > 0;
    const hasConfirmNewPassword = data.confirmNewPassword.length > 0;

    if (!hasNewPassword && !hasConfirmNewPassword) {
      return;
    }

    if (data.newPassword.length < 8) {
      ctx.addIssue({
        code: 'custom',
        message: 'A nova senha deve ter no mínimo 8 caracteres',
        path: ['newPassword'],
      });
    }

    if (data.currentPassword.length === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'Senha atual é obrigatória para alterar a senha',
        path: ['currentPassword'],
      });
    }

    if (data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({
        code: 'custom',
        message: 'As senhas não coincidem',
        path: ['confirmNewPassword'],
      });
    }
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type UpdateAccountFormValues = z.input<typeof updateAccountSchema>;
