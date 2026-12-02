export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  status: number;
  message: string;
  error: string | Record<string, unknown> | null;
  data: T | null;
  meta: PaginationMeta | null;
}
