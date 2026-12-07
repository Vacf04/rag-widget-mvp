import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import type { AllowedOriginView } from './interfaces/tenant-widget.interface.js';
import { TenantsService } from './tenants.service.js';
import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ALLOWED_ORIGINS,
} from './utils/origin-validator.js';

function createDbMock(overrides: {
  tenantSelectResult?: unknown[];
  originsListResult?: unknown[];
  existingOriginsResult?: unknown[];
  insertResult?: unknown[];
  insertError?: unknown;
  deleteResult?: unknown[];
}) {
  const selectWhere = vi.fn().mockImplementation(() => {
    const result = Promise.resolve(overrides.existingOriginsResult ?? []);
    return Object.assign(result, {
      limit: vi.fn().mockResolvedValue(overrides.tenantSelectResult ?? []),
      orderBy: vi.fn().mockResolvedValue(overrides.originsListResult ?? []),
    });
  });

  const select = vi.fn().mockReturnValue({
    from: vi.fn().mockReturnValue({ where: selectWhere }),
  });

  const insertValues = vi.fn().mockImplementation(() => ({
    returning: vi.fn().mockImplementation(() => {
      if (overrides.insertError) {
        return Promise.reject(overrides.insertError);
      }
      return Promise.resolve(overrides.insertResult ?? []);
    }),
  }));
  const insert = vi.fn().mockReturnValue({ values: insertValues });

  const deleteWhere = vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(overrides.deleteResult ?? []),
  });
  const del = vi.fn().mockReturnValue({ where: deleteWhere });

  return {
    db: { select, insert, delete: del } as unknown as DrizzleDb,
    select,
    selectWhere,
    insert,
    insertValues,
    del,
    deleteWhere,
  };
}

describe('TenantsService', () => {
  it('returns publicKey and allowedOrigins ordered newest first without tenantId', async () => {
    const origins: AllowedOriginView[] = [
      {
        id: 'orig-new',
        origin: 'https://new.example.com',
        createdAt: new Date('2026-12-07T15:00:00.000Z'),
      },
      {
        id: 'orig-old',
        origin: 'https://old.example.com',
        createdAt: new Date('2026-12-07T10:00:00.000Z'),
      },
    ];
    const { db, select, selectWhere } = createDbMock({
      tenantSelectResult: [{ publicKey: 'pk_test_123' }],
      originsListResult: origins,
    });
    const service = new TenantsService(db);

    const result = await service.getWidgetConfig('tenant-1');

    expect(select).toHaveBeenCalledTimes(2);
    expect(selectWhere).toHaveBeenCalledTimes(2);
    expect(result).toEqual({
      publicKey: 'pk_test_123',
      allowedOrigins: origins,
    });
    for (const item of result.allowedOrigins) {
      expect('tenantId' in item).toBe(false);
    }
  });

  it('throws UnauthorizedException when tenant does not exist in getWidgetConfig', async () => {
    const { db } = createDbMock({ tenantSelectResult: [] });
    const service = new TenantsService(db);

    await expect(service.getWidgetConfig('missing-tenant')).rejects.toThrow(
      new UnauthorizedException('Conta não encontrada'),
    );
  });

  it('normalizes a valid origin, inserts it for the tenant, and returns AllowedOriginView', async () => {
    const createdAt = new Date('2026-12-07T16:00:00.000Z');
    const created: AllowedOriginView = {
      id: 'orig-1',
      origin: 'https://app.example.com',
      createdAt,
    };
    const { db, insertValues } = createDbMock({
      existingOriginsResult: [],
      insertResult: [created],
    });
    const service = new TenantsService(db);

    const result = await service.addAllowedOrigin(
      'tenant-1',
      '  HTTPS://App.Example.COM:443/  ',
    );

    expect(insertValues).toHaveBeenCalledWith({
      tenantId: 'tenant-1',
      origin: 'https://app.example.com',
    });
    expect(result).toEqual(created);
    expect('tenantId' in result).toBe(false);
  });

  it('throws BadRequestException and persists nothing for invalid origin formats', async () => {
    const { db, select, insert } = createDbMock({});
    const service = new TenantsService(db);

    for (const bad of [
      '',
      'ftp://example.com',
      'https://*.example.com',
      'https://example.com/contato',
      'https://example.com?a=1',
      'https://example.com#hash',
      'https://user:pass@example.com',
    ]) {
      await expect(service.addAllowedOrigin('tenant-1', bad)).rejects.toThrow(
        new BadRequestException(INVALID_ORIGIN_MESSAGE),
      );
    }

    expect(select).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('throws BadRequestException when tenant already has 20 allowed origins', async () => {
    const twentyOrigins = Array.from({ length: MAX_ALLOWED_ORIGINS }, (_, i) => ({
      id: `orig-${i}`,
      origin: `https://site-${i}.example.com`,
    }));
    const { db, insert } = createDbMock({
      existingOriginsResult: twentyOrigins,
    });
    const service = new TenantsService(db);

    await expect(
      service.addAllowedOrigin('tenant-1', 'https://site-21.example.com'),
    ).rejects.toThrow(
      new BadRequestException('Limite máximo de 20 domínios atingido.'),
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it('throws ConflictException when normalized origin is already registered for the same tenant', async () => {
    const { db, insert } = createDbMock({
      existingOriginsResult: [
        { id: 'orig-1', origin: 'https://exemplo.com' },
      ],
    });
    const service = new TenantsService(db);

    await expect(
      service.addAllowedOrigin('tenant-1', 'HTTPS://Exemplo.com/'),
    ).rejects.toThrow(
      new ConflictException('Este domínio já está cadastrado.'),
    );
    expect(insert).not.toHaveBeenCalled();
  });

  it('maps PostgreSQL unique violation 23505 to ConflictException', async () => {
    const pgError = Object.assign(new Error('duplicate key value'), {
      cause: { code: '23505' },
    });
    const { db } = createDbMock({
      existingOriginsResult: [],
      insertError: pgError,
    });
    const service = new TenantsService(db);

    await expect(
      service.addAllowedOrigin('tenant-1', 'https://race.example.com'),
    ).rejects.toThrow(
      new ConflictException('Este domínio já está cadastrado.'),
    );
  });

  it('maps direct code 23505 unique violation error to ConflictException', async () => {
    const pgError = Object.assign(new Error('duplicate key value'), {
      code: '23505',
    });
    const { db } = createDbMock({
      existingOriginsResult: [],
      insertError: pgError,
    });
    const service = new TenantsService(db);

    await expect(
      service.addAllowedOrigin('tenant-1', 'https://race2.example.com'),
    ).rejects.toThrow(
      new ConflictException('Este domínio já está cadastrado.'),
    );
  });

  it('rethrows unexpected database errors on insert', async () => {
    const { db } = createDbMock({
      existingOriginsResult: [],
      insertError: new Error('connection terminated'),
    });
    const service = new TenantsService(db);

    await expect(
      service.addAllowedOrigin('tenant-1', 'https://ok.example.com'),
    ).rejects.toThrow('connection terminated');
  });

  it('deletes an owned allowed origin and returns { deleted: true }', async () => {
    const { db, deleteWhere } = createDbMock({
      deleteResult: [{ id: 'orig-1' }],
    });
    const service = new TenantsService(db);

    const result = await service.removeAllowedOrigin('tenant-1', 'orig-1');

    expect(deleteWhere).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ deleted: true });
  });

  it('throws NotFoundException when deleting a missing or foreign-tenant origin', async () => {
    const { db } = createDbMock({ deleteResult: [] });
    const service = new TenantsService(db);

    await expect(
      service.removeAllowedOrigin('tenant-1', 'orig-foreign'),
    ).rejects.toThrow(new NotFoundException('Origem não encontrada.'));
  });
});
