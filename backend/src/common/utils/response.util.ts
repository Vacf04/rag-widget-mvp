import { HttpStatus } from '@nestjs/common';
import type {
  ApiResponse,
  PaginationMeta,
} from '../interfaces/api-response.interface.js';

export class ApiResponseUtil {
  static success<T>(
    data: T,
    message: string,
    status: number = HttpStatus.OK,
    meta: PaginationMeta | null = null,
  ): ApiResponse<T> {
    return {
      success: true,
      status,
      message,
      error: null,
      data,
      meta,
    };
  }
}
