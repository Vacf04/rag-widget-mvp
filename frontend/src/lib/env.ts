import { z } from 'zod';

const clientEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.url(),
  NEXT_PUBLIC_APP_URL: z.url(),
});

const serverEnvSchema = clientEnvSchema.extend({
  INTERNAL_API_URL: z.url().optional(),
});

export type AppEnv = z.infer<typeof serverEnvSchema>;

const isServer = typeof window === 'undefined';

function parseEnv(): AppEnv {
  const raw = {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
  };

  const schema = isServer ? serverEnvSchema : clientEnvSchema;
  const parsed = schema.safeParse(raw);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid frontend environment variables: ${formatted}`);
  }

  return parsed.data;
}

export const env: AppEnv = parseEnv();
