import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/decorators/public.decorator.js';
import type { ApiResponse } from '../../common/interfaces/api-response.interface.js';
import { ApiResponseUtil } from '../../common/utils/response.util.js';
import { AuthService } from './auth.service.js';
import { CurrentTenant } from './decorators/current-tenant.decorator.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import type {
  AuthenticatedTenant,
  AuthTokenPayload,
  DeleteAccountResult,
  TenantProfile,
} from './interfaces/auth.interface.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async register(
    @Body() dto: RegisterDto,
  ): Promise<ApiResponse<AuthTokenPayload>> {
    const data = await this.authService.register(dto);
    return ApiResponseUtil.success(
      data,
      'Conta criada com sucesso',
      HttpStatus.CREATED,
    );
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async login(@Body() dto: LoginDto): Promise<ApiResponse<AuthTokenPayload>> {
    const data = await this.authService.login(dto);
    return ApiResponseUtil.success(
      data,
      'Login realizado com sucesso',
      HttpStatus.OK,
    );
  }

  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMe(
    @CurrentTenant() tenant: AuthenticatedTenant,
  ): Promise<ApiResponse<TenantProfile>> {
    const data = await this.authService.getMe(tenant.id);
    return ApiResponseUtil.success(
      data,
      'Dados do tenant recuperados com sucesso',
      HttpStatus.OK,
    );
  }

  @Put('me')
  @HttpCode(HttpStatus.OK)
  async updateMe(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @Body() dto: UpdateMeDto,
  ): Promise<ApiResponse<TenantProfile>> {
    const data = await this.authService.updateMe(tenant.id, dto);
    return ApiResponseUtil.success(
      data,
      'Dados atualizados com sucesso',
      HttpStatus.OK,
    );
  }

  @Delete('me')
  @HttpCode(HttpStatus.OK)
  async deleteMe(
    @CurrentTenant() tenant: AuthenticatedTenant,
  ): Promise<ApiResponse<DeleteAccountResult>> {
    const data = await this.authService.deleteMe(tenant.id);
    return ApiResponseUtil.success(
      data,
      'Conta excluída com sucesso',
      HttpStatus.OK,
    );
  }
}
