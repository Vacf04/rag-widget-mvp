import { apiClient } from '@/lib/api-client';
import type { ApiResponse } from '@/types/api';
import type { WidgetConfig } from '@/features/widget/types';

export async function getWidgetConfig(): Promise<ApiResponse<WidgetConfig>> {
  return apiClient<WidgetConfig>('/tenants/widget', {
    method: 'GET',
    cache: 'no-store',
  });
}
