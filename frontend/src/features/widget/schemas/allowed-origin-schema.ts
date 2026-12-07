import { z } from 'zod';
import {
  INVALID_ORIGIN_MESSAGE,
  normalizeOriginInput,
} from '@/features/widget/utils/widget-snippet';

export const allowedOriginSchema = z.object({
  origin: z.string().refine((value) => normalizeOriginInput(value) !== null, {
    message: INVALID_ORIGIN_MESSAGE,
  }),
});

export type AllowedOriginFormValues = z.infer<typeof allowedOriginSchema>;
