import { cache } from 'react';
import { apiClient } from '@/lib/api-client';
import type { EmbedConfig } from '@/features/embed/types';
import type { ApiResponse } from '@/types/api';

export const getEmbedConfig = cache(
  async (publicKey: string): Promise<ApiResponse<EmbedConfig>> => {
    return apiClient<EmbedConfig>(
      `/chat/widget/${encodeURIComponent(publicKey)}/config`,
      {
        method: 'GET',
        token: '',
        cache: 'no-store',
      },
    );
  },
);
