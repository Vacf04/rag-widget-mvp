import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import {
  DRIZZLE_DB,
  type DrizzleDb,
} from '../../infra/database/database.module.js';
import { allowedOrigins, tenants } from '../../infra/database/schema.js';
import type {
  AllowedOriginView,
  DeleteAllowedOriginResult,
  WidgetConfigView,
} from './interfaces/tenant-widget.interface.js';
import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ALLOWED_ORIGINS,
  normalizeAllowedOrigin,
} from './utils/origin-validator.js';

const ALLOWED_ORIGIN_VIEW_SELECTION = {
  id: allowedOrigins.id,
  origin: allowedOrigins.origin,
  createdAt: allowedOrigins.createdAt,
};

function isUniqueViolationError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const err = error as { code?: unknown; cause?: { code?: unknown } };
  return err.code === '23505' || err.cause?.code === '23505';
}

@Injectable()
export class TenantsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

  async getWidgetConfig(tenantId: string): Promise<WidgetConfigView> {
    const [tenant] = await this.db
      .select({ publicKey: tenants.publicKey })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!tenant) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    const origins = await this.db
      .select(ALLOWED_ORIGIN_VIEW_SELECTION)
      .from(allowedOrigins)
      .where(eq(allowedOrigins.tenantId, tenantId))
      .orderBy(desc(allowedOrigins.createdAt));

    return {
      publicKey: tenant.publicKey,
      allowedOrigins: origins,
    };
  }

  async addAllowedOrigin(
    tenantId: string,
    rawOrigin: string,
  ): Promise<AllowedOriginView> {
    const normalizedOrigin = normalizeAllowedOrigin(rawOrigin);
    if (!normalizedOrigin) {
      throw new BadRequestException(INVALID_ORIGIN_MESSAGE);
    }

    const existingOrigins = await this.db
      .select({
        id: allowedOrigins.id,
        origin: allowedOrigins.origin,
      })
      .from(allowedOrigins)
      .where(eq(allowedOrigins.tenantId, tenantId));

    if (existingOrigins.length >= MAX_ALLOWED_ORIGINS) {
      throw new BadRequestException('Limite máximo de 20 domínios atingido.');
    }

    if (existingOrigins.some((row) => row.origin === normalizedOrigin)) {
      throw new ConflictException('Este domínio já está cadastrado.');
    }

    try {
      const [created] = await this.db
        .insert(allowedOrigins)
        .values({
          tenantId,
          origin: normalizedOrigin,
        })
        .returning(ALLOWED_ORIGIN_VIEW_SELECTION);

      return created;
    } catch (error) {
      if (isUniqueViolationError(error)) {
        throw new ConflictException('Este domínio já está cadastrado.');
      }
      throw error;
    }
  }

  async removeAllowedOrigin(
    tenantId: string,
    originId: string,
  ): Promise<DeleteAllowedOriginResult> {
    const [deleted] = await this.db
      .delete(allowedOrigins)
      .where(
        and(
          eq(allowedOrigins.id, originId),
          eq(allowedOrigins.tenantId, tenantId),
        ),
      )
      .returning({ id: allowedOrigins.id });

    if (!deleted) {
      throw new NotFoundException('Origem não encontrada.');
    }

    return { deleted: true };
  }
}
