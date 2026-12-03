import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service.js';
import { Public } from './common/decorators/public.decorator.js';
import type { ApiResponse } from './common/interfaces/api-response.interface.js';
import { ApiResponseUtil } from './common/utils/response.util.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Public()
  @Get('health')
  getHealth(): ApiResponse<{ status: string }> {
    return ApiResponseUtil.success(
      { status: this.appService.getHealth() },
      'API operacional',
    );
  }
}
