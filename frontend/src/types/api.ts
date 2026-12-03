export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPreviousPage?: boolean;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  status: number;
  message: string;
  error: string | Record<string, unknown> | null;
  data: T | null;
  meta: PaginationMeta | null;
}

export interface ActionResponse<T = null> {
  success: boolean;
  message: string;
  error: ApiResponse['error'];
  data: T | null;
}
