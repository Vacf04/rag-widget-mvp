import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { and, eq, ne } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { EnvConfig } from '../../common/config/env.config.js';
import { DRIZZLE_DB, type DrizzleDb } from '../../infra/database/database.module.js';
import { tenants } from '../../infra/database/schema.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { UpdateMeDto } from './dto/update-me.dto.js';
import type {
  AuthTokenPayload,
  DeleteAccountResult,
  JwtPayload,
  TenantProfile,
} from './interfaces/auth.interface.js';
import { PasswordProvider } from './providers/password.provider.js';

function isUniqueViolationError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const err = error as { code?: unknown; cause?: { code?: unknown } };
  return err.code === '23505' || err.cause?.code === '23505';
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    private readonly jwtService: JwtService,
    private readonly passwordProvider: PasswordProvider,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async register(dto: RegisterDto): Promise<AuthTokenPayload> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const trimmedName = dto.name.trim();

    // Always hash before checking existence so duplicate-email timing matches normal registration.
    const passwordHash = await this.passwordProvider.hash(dto.password);

    const [existing] = await this.db
      .select({ id: tenants.id })
      .from(tenants)
      .where(eq(tenants.email, normalizedEmail))
      .limit(1);

    if (existing) {
      throw new BadRequestException('Não foi possível concluir o cadastro');
    }

    const publicKey = `pk_${randomBytes(16).toString('hex')}`;

    let created: { id: string; email: string } | undefined;
    try {
      [created] = await this.db
        .insert(tenants)
        .values({
          name: trimmedName,
          email: normalizedEmail,
          passwordHash,
          publicKey,
        })
        .returning({
          id: tenants.id,
          email: tenants.email,
        });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        throw new BadRequestException('Não foi possível concluir o cadastro');
      }
      throw error;
    }

    const payload: JwtPayload = {
      sub: created.id,
      email: created.email,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken };
  }

  async login(dto: LoginDto): Promise<AuthTokenPayload> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const [tenant] = await this.db
      .select({
        id: tenants.id,
        email: tenants.email,
        passwordHash: tenants.passwordHash,
      })
      .from(tenants)
      .where(eq(tenants.email, normalizedEmail))
      .limit(1);

    if (!tenant) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const isValid = await this.passwordProvider.verify(
      dto.password,
      tenant.passwordHash,
    );

    if (!isValid) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const payload: JwtPayload = {
      sub: tenant.id,
      email: tenant.email,
    };
    const accessToken = await this.jwtService.signAsync(payload);

    return { accessToken };
  }

  async getMe(tenantId: string): Promise<TenantProfile> {
    const [tenant] = await this.db
      .select({
        id: tenants.id,
        name: tenants.name,
        email: tenants.email,
        publicKey: tenants.publicKey,
        createdAt: tenants.createdAt,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!tenant) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    return {
      id: tenant.id,
      name: tenant.name,
      email: tenant.email,
      publicKey: tenant.publicKey,
      createdAt: tenant.createdAt.toISOString(),
    };
  }

  async updateMe(tenantId: string, dto: UpdateMeDto): Promise<TenantProfile> {
    const [currentTenant] = await this.db
      .select({
        id: tenants.id,
        email: tenants.email,
        passwordHash: tenants.passwordHash,
      })
      .from(tenants)
      .where(eq(tenants.id, tenantId))
      .limit(1);

    if (!currentTenant) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    const normalizedEmail = dto.email.trim().toLowerCase();
    const trimmedName = dto.name.trim();

    if (normalizedEmail !== currentTenant.email) {
      const [conflicting] = await this.db
        .select({ id: tenants.id })
        .from(tenants)
        .where(
          and(eq(tenants.email, normalizedEmail), ne(tenants.id, tenantId)),
        )
        .limit(1);

      if (conflicting) {
        throw new ConflictException('E-mail já cadastrado');
      }
    }

    const updateValues: {
      name: string;
      email: string;
      passwordHash?: string;
    } = {
      name: trimmedName,
      email: normalizedEmail,
    };

    if (dto.newPassword !== undefined) {
      if (!dto.currentPassword) {
        throw new BadRequestException(
          'Senha atual é obrigatória para alterar a senha',
        );
      }

      const isCurrentValid = await this.passwordProvider.verify(
        dto.currentPassword,
        currentTenant.passwordHash,
      );

      if (!isCurrentValid) {
        throw new UnauthorizedException('Senha atual incorreta');
      }

      updateValues.passwordHash = await this.passwordProvider.hash(
        dto.newPassword,
      );
    }

    let updated:
      | {
          id: string;
          name: string;
          email: string;
          publicKey: string;
          createdAt: Date;
        }
      | undefined;

    try {
      [updated] = await this.db
        .update(tenants)
        .set(updateValues)
        .where(eq(tenants.id, tenantId))
        .returning({
          id: tenants.id,
          name: tenants.name,
          email: tenants.email,
          publicKey: tenants.publicKey,
          createdAt: tenants.createdAt,
        });
    } catch (error) {
      if (isUniqueViolationError(error)) {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw error;
    }

    if (!updated) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      publicKey: updated.publicKey,
      createdAt: updated.createdAt.toISOString(),
    };
  }

  async deleteMe(tenantId: string): Promise<DeleteAccountResult> {
    const [deleted] = await this.db
      .delete(tenants)
      .where(eq(tenants.id, tenantId))
      .returning({ id: tenants.id });

    if (!deleted) {
      throw new UnauthorizedException('Conta não encontrada');
    }

    const uploadDir = this.configService.get('UPLOAD_DIR', { infer: true });
    const tenantUploadDir = join(uploadDir, tenantId);
    await rm(tenantUploadDir, { recursive: true, force: true });

    return { deleted: true };
  }
}
