import {
  createParamDecorator,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedTenant } from '../interfaces/auth.interface.js';

type AuthenticatedRequest = Request & {
  tenant?: AuthenticatedTenant;
};

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedTenant => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.tenant) {
      throw new UnauthorizedException('Tenant não autenticado');
    }
    return request.tenant;
  },
);
