import { cache } from 'react';
import { apiClient } from '@/lib/api-client';
import type { TenantProfile } from '@/features/auth/types';
import { getAuthToken } from '@/features/auth/utils/auth-cookies';

export const getCurrentTenant = cache(
  async (): Promise<TenantProfile | null> => {
    const token = await getAuthToken();

    if (!token) {
      return null;
    }

    const response = await apiClient<TenantProfile>('/auth/me', {
      method: 'GET',
      token,
      cache: 'no-store',
    });

    if (!response.success || !response.data) {
      return null;
    }

    return response.data;
  },
);
