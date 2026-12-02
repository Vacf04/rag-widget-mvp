import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { mkdtemp, access, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EnvConfig } from '../../common/config/env.config.js';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import { AuthService } from './auth.service.js';
import { PasswordProvider } from './providers/password.provider.js';

function createDbMock(overrides: {
  selectResults?: unknown[][];
  insertResult?: unknown[];
  insertError?: unknown;
  updateResult?: unknown[];
  updateError?: unknown;
  deleteResult?: unknown[];
}) {
  const selectQueue = [...(overrides.selectResults ?? [])];
  const select = vi.fn().mockImplementation(() => ({
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockReturnValue({
        limit: vi.fn().mockImplementation(() => Promise.resolve(selectQueue.shift() ?? [])),
      }),
    }),
  }));

  const insertValues = vi.fn().mockImplementation(() => ({
    returning: vi.fn().mockImplementation(() => {
      if (overrides.insertError) {
        return Promise.reject(overrides.insertError);
      }
      return Promise.resolve(overrides.insertResult ?? []);
    }),
  }));
  const insert = vi.fn().mockReturnValue({ values: insertValues });

  const updateSet = vi.fn().mockImplementation(() => ({
    where: vi.fn().mockReturnValue({
      returning: vi.fn().mockImplementation(() => {
        if (overrides.updateError) {
          return Promise.reject(overrides.updateError);
        }
        return Promise.resolve(overrides.updateResult ?? []);
      }),
    }),
  }));
  const update = vi.fn().mockReturnValue({ set: updateSet });

  const del = vi.fn().mockReturnValue({
    where: vi.fn().mockReturnValue({
      returning: vi.fn().mockResolvedValue(overrides.deleteResult ?? []),
    }),
  });

  return {
    db: { select, insert, update, delete: del } as unknown as DrizzleDb,
    select,
    insert,
    insertValues,
    update,
    updateSet,
    del,
  };
}

function createService(
  db: DrizzleDb,
  options?: {
    jwtService?: Partial<JwtService>;
    passwordProvider?: Partial<PasswordProvider>;
    uploadDir?: string;
  },
) {
  const jwtService = {
    signAsync: vi.fn().mockResolvedValue('signed-jwt-token'),
    ...options?.jwtService,
  } as unknown as JwtService;

  const passwordProvider = {
    hash: vi.fn().mockResolvedValue('salt:hashed-key'),
    verify: vi.fn().mockResolvedValue(true),
    ...options?.passwordProvider,
  } as unknown as PasswordProvider;

  const configService = {
    get: vi.fn().mockReturnValue(options?.uploadDir ?? './uploads'),
  } as unknown as ConfigService<EnvConfig, true>;

  return {
    service: new AuthService(db, jwtService, passwordProvider, configService),
    jwtService,
    passwordProvider,
    configService,
  };
}

describe('AuthService', () => {
  it('registers a tenant with normalized email, hashed password, pk_ publicKey, and returns accessToken', async () => {
    const { db, insertValues } = createDbMock({
      selectResults: [[]],
      insertResult: [{ id: 'tenant-1', email: 'admin@acme.com' }],
    });
    const { service, jwtService, passwordProvider } = createService(db);

    const result = await service.register({
      name: '  Acme Corp  ',
      email: '  ADMIN@Acme.com  ',
      password: 'password123',
    });

    expect(result).toEqual({ accessToken: 'signed-jwt-token' });
    expect(passwordProvider.hash).toHaveBeenCalledWith('password123');
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Acme Corp',
        email: 'admin@acme.com',
        passwordHash: 'salt:hashed-key',
        publicKey: expect.stringMatching(/^pk_[0-9a-f]{32}$/),
      }),
    );
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'tenant-1',
      email: 'admin@acme.com',
    });
  });

  it('hashes password and throws generic BadRequestException when registering an already existing email', async () => {
    const { db } = createDbMock({
      selectResults: [[{ id: 'existing-id' }]],
    });
    const { service, passwordProvider } = createService(db);

    await expect(
      service.register({
        name: 'Acme',
        email: 'admin@acme.com',
        password: 'password123',
      }),
    ).rejects.toThrow(
      new BadRequestException('Não foi possível concluir o cadastro'),
    );
    expect(passwordProvider.hash).toHaveBeenCalledWith('password123');
  });

  it('maps PostgreSQL unique constraint 23505 to BadRequestException on register', async () => {
    const pgError = Object.assign(new Error('duplicate key value'), {
      cause: { code: '23505' },
    });
    const { db } = createDbMock({
      selectResults: [[]],
      insertError: pgError,
    });
    const { service } = createService(db);

    await expect(
      service.register({
        name: 'Acme',
        email: 'race@acme.com',
        password: 'password123',
      }),
    ).rejects.toThrow(
      new BadRequestException('Não foi possível concluir o cadastro'),
    );
  });

  it('logs in with valid normalized email and password and returns accessToken', async () => {
    const { db } = createDbMock({
      selectResults: [
        [
          {
            id: 'tenant-1',
            email: 'admin@acme.com',
            passwordHash: 'salt:hashed-key',
          },
        ],
      ],
    });
    const { service, jwtService } = createService(db);

    const result = await service.login({
      email: '  ADMIN@ACME.COM ',
      password: 'password123',
    });

    expect(result).toEqual({ accessToken: 'signed-jwt-token' });
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'tenant-1',
      email: 'admin@acme.com',
    });
  });

  it('throws UnauthorizedException on login when email is not found', async () => {
    const { db } = createDbMock({ selectResults: [[]] });
    const { service } = createService(db);

    await expect(
      service.login({
        email: 'missing@acme.com',
        password: 'password123',
      }),
    ).rejects.toThrow(new UnauthorizedException('Credenciais inválidas'));
  });

  it('throws UnauthorizedException on login when password does not match', async () => {
    const { db } = createDbMock({
      selectResults: [
        [
          {
            id: 'tenant-1',
            email: 'admin@acme.com',
            passwordHash: 'salt:hashed-key',
          },
        ],
      ],
    });
    const { service } = createService(db, {
      passwordProvider: { verify: vi.fn().mockResolvedValue(false) },
    });

    await expect(
      service.login({
        email: 'admin@acme.com',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(new UnauthorizedException('Credenciais inválidas'));
  });

  it('returns TenantProfile without passwordHash on getMe', async () => {
    const createdAt = new Date('2026-01-15T10:00:00.000Z');
    const { db } = createDbMock({
      selectResults: [
        [
          {
            id: 'tenant-1',
            name: 'Acme Corp',
            email: 'admin@acme.com',
            publicKey: 'pk_1234',
            createdAt,
          },
        ],
      ],
    });
    const { service } = createService(db);

    const profile = await service.getMe('tenant-1');

    expect(profile).toEqual({
      id: 'tenant-1',
      name: 'Acme Corp',
      email: 'admin@acme.com',
      publicKey: 'pk_1234',
      createdAt: '2026-01-15T10:00:00.000Z',
    });
    expect('passwordHash' in profile).toBe(false);
  });

  it('throws UnauthorizedException on getMe when tenant does not exist', async () => {
    const { db } = createDbMock({ selectResults: [[]] });
    const { service } = createService(db);

    await expect(service.getMe('deleted-id')).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('updates name and normalized email without touching passwordHash', async () => {
    const createdAt = new Date('2026-01-15T10:00:00.000Z');
    const { db, updateSet } = createDbMock({
      selectResults: [
        [{ id: 'tenant-1', email: 'old@acme.com', passwordHash: 'salt:old' }],
        [],
      ],
      updateResult: [
        {
          id: 'tenant-1',
          name: 'New Acme',
          email: 'new@acme.com',
          publicKey: 'pk_1234',
          createdAt,
        },
      ],
    });
    const { service } = createService(db);

    const updated = await service.updateMe('tenant-1', {
      name: '  New Acme ',
      email: ' NEW@Acme.com ',
    });

    expect(updateSet).toHaveBeenCalledWith({
      name: 'New Acme',
      email: 'new@acme.com',
    });
    expect(updated.email).toBe('new@acme.com');
  });

  it('throws BadRequestException on updateMe when newPassword is provided without currentPassword', async () => {
    const { db } = createDbMock({
      selectResults: [
        [{ id: 'tenant-1', email: 'admin@acme.com', passwordHash: 'salt:old' }],
      ],
    });
    const { service } = createService(db);

    await expect(
      service.updateMe('tenant-1', {
        name: 'Acme',
        email: 'admin@acme.com',
        newPassword: 'newpassword123',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws UnauthorizedException on updateMe when currentPassword is incorrect', async () => {
    const { db } = createDbMock({
      selectResults: [
        [{ id: 'tenant-1', email: 'admin@acme.com', passwordHash: 'salt:old' }],
      ],
    });
    const { service } = createService(db, {
      passwordProvider: { verify: vi.fn().mockResolvedValue(false) },
    });

    await expect(
      service.updateMe('tenant-1', {
        name: 'Acme',
        email: 'admin@acme.com',
        currentPassword: 'wrong-password',
        newPassword: 'newpassword123',
      }),
    ).rejects.toThrow(new UnauthorizedException('Senha atual incorreta'));
  });

  it('throws ConflictException on updateMe when changing to an email owned by another tenant', async () => {
    const { db } = createDbMock({
      selectResults: [
        [{ id: 'tenant-1', email: 'old@acme.com', passwordHash: 'salt:old' }],
        [{ id: 'tenant-2' }],
      ],
    });
    const { service } = createService(db);

    await expect(
      service.updateMe('tenant-1', {
        name: 'Acme',
        email: 'taken@acme.com',
      }),
    ).rejects.toThrow(new ConflictException('E-mail já cadastrado'));
  });

  it('deletes tenant row and removes upload directory (ignoring ENOENT)', async () => {
    const tempBaseDir = await mkdtemp(join(tmpdir(), 'rag-auth-test-'));
    const tenantUploadDir = join(tempBaseDir, 'tenant-1');
    await mkdir(tenantUploadDir, { recursive: true });

    const { db } = createDbMock({
      deleteResult: [{ id: 'tenant-1' }],
    });
    const { service } = createService(db, { uploadDir: tempBaseDir });

    const result = await service.deleteMe('tenant-1');
    expect(result).toEqual({ deleted: true });
    await expect(access(tenantUploadDir)).rejects.toThrow();

    // Also succeeds when upload directory does not exist (ENOENT ignored)
    const { db: db2 } = createDbMock({
      deleteResult: [{ id: 'tenant-nonexistent-dir' }],
    });
    const { service: service2 } = createService(db2, { uploadDir: tempBaseDir });
    await expect(service2.deleteMe('tenant-nonexistent-dir')).resolves.toEqual({
      deleted: true,
    });
  });
});
