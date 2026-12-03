import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { eq } from 'drizzle-orm';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator.js';
import { DRIZZLE_DB, type DrizzleDb } from '../../../infra/database/database.module.js';
import { tenants } from '../../../infra/database/schema.js';
import type {
  AuthenticatedTenant,
  JwtPayload,
} from '../interfaces/auth.interface.js';

type AuthenticatedRequest = Request & {
  tenant?: AuthenticatedTenant;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Token de autenticação ausente ou inválido');
    }

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token de autenticação inválido ou expirado');
    }

    if (!payload?.sub) {
      throw new UnauthorizedException('Token de autenticação inválido');
    }

    const [tenant] = await this.db
      .select({
        id: tenants.id,
        email: tenants.email,
      })
      .from(tenants)
      .where(eq(tenants.id, payload.sub))
      .limit(1);

    if (!tenant) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    request.tenant = {
      id: tenant.id,
      email: tenant.email,
    };

    return true;
  }

  private extractBearerToken(request: Request): string | null {
    const authorization = request.headers.authorization;
    if (!authorization) {
      return null;
    }

    const [scheme, token] = authorization.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return null;
    }

    return token;
  }
}
