import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { ApiResponse } from '../../common/interfaces/api-response.interface.js';
import { ApiResponseUtil } from '../../common/utils/response.util.js';
import { CurrentTenant } from '../auth/decorators/current-tenant.decorator.js';
import type { AuthenticatedTenant } from '../auth/interfaces/auth.interface.js';
import { CreateAllowedOriginDto } from './dto/create-allowed-origin.dto.js';
import type {
  AllowedOriginView,
  DeleteAllowedOriginResult,
  WidgetConfigView,
} from './interfaces/tenant-widget.interface.js';
import { TenantsService } from './tenants.service.js';

@Controller('tenants')
export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  @Get('widget')
  @HttpCode(HttpStatus.OK)
  async getWidgetConfig(
    @CurrentTenant() tenant: AuthenticatedTenant,
  ): Promise<ApiResponse<WidgetConfigView>> {
    const data = await this.tenantsService.getWidgetConfig(tenant.id);
    return ApiResponseUtil.success(
      data,
      'Configurações do widget recuperadas com sucesso.',
      HttpStatus.OK,
    );
  }

  @Post('allowed-origins')
  @HttpCode(HttpStatus.CREATED)
  async addAllowedOrigin(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @Body() dto: CreateAllowedOriginDto,
  ): Promise<ApiResponse<AllowedOriginView>> {
    const data = await this.tenantsService.addAllowedOrigin(
      tenant.id,
      dto.origin,
    );
    return ApiResponseUtil.success(
      data,
      'Domínio adicionado com sucesso.',
      HttpStatus.CREATED,
    );
  }

  @Delete('allowed-origins/:id')
  @HttpCode(HttpStatus.OK)
  async removeAllowedOrigin(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiResponse<DeleteAllowedOriginResult>> {
    const data = await this.tenantsService.removeAllowedOrigin(tenant.id, id);
    return ApiResponseUtil.success(
      data,
      'Domínio removido com sucesso.',
      HttpStatus.OK,
    );
  }
}
