import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import {
  DatabaseModule,
  DRIZZLE_DB,
  type DrizzleDb,
} from '../src/infra/database/database.module.js';
import { allowedOrigins, tenants } from '../src/infra/database/schema.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { TenantsModule } from '../src/modules/tenants/tenants.module.js';
import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ALLOWED_ORIGINS,
} from '../src/modules/tenants/utils/origin-validator.js';

interface TenantRow {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  publicKey: string;
  createdAt: Date;
}

interface AllowedOriginRow {
  id: string;
  tenantId: string;
  origin: string;
  createdAt: Date;
}

interface SqlCondition {
  column: string;
  op: '=' | '<>';
  value: unknown;
}

function extractSqlConditions(expr: unknown): SqlCondition[] {
  if (!expr || typeof expr !== 'object' || !('queryChunks' in expr)) {
    return [];
  }

  const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
  const nested = chunks.flatMap((chunk) => extractSqlConditions(chunk));

  let columnName: string | undefined;
  let op: '=' | '<>' | undefined;
  let paramValue: unknown;
  let hasParam = false;

  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object') {
      if (
        'name' in chunk &&
        typeof (chunk as { name: unknown }).name === 'string'
      ) {
        columnName = (chunk as { name: string }).name;
      } else if (
        'value' in chunk &&
        Array.isArray((chunk as { value: unknown }).value)
      ) {
        const text = (chunk as { value: string[] }).value.join('');
        if (text.includes('<>') || text.includes('!=')) {
          op = '<>';
        } else if (text.includes('=')) {
          op = '=';
        }
      } else if ('value' in chunk && 'encoder' in chunk) {
        paramValue = (chunk as { value: unknown }).value;
        hasParam = true;
      }
    }
  }

  if (columnName && op && hasParam) {
    return [...nested, { column: columnName, op, value: paramValue }];
  }

  return nested;
}

function getFieldValue(
  row: TenantRow | AllowedOriginRow,
  column: string,
): unknown {
  if (column === 'id') return row.id;
  if (column === 'email' && 'email' in row) return row.email;
  if (column === 'tenant_id' && 'tenantId' in row) return row.tenantId;
  if (column === 'origin' && 'origin' in row) return row.origin;
  return undefined;
}

function matchesConditions(
  row: TenantRow | AllowedOriginRow,
  expr: unknown,
): boolean {
  const conditions = extractSqlConditions(expr);
  return conditions.every((cond) => {
    const rowValue = getFieldValue(row, cond.column);
    return cond.op === '=' ? rowValue === cond.value : rowValue !== cond.value;
  });
}

function projectRow<T extends object>(
  row: T,
  selection: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(selection)) {
    if (key in row) {
      result[key] = row[key as keyof T];
    }
  }
  return result;
}

function createInMemoryDrizzleDb() {
  const tenantRows: TenantRow[] = [];
  const allowedOriginRows: AllowedOriginRow[] = [];

  const getTableRows = (table: unknown): Array<TenantRow | AllowedOriginRow> => {
    if (table === tenants) return tenantRows;
    if (table === allowedOrigins) return allowedOriginRows;
    throw new Error('Unexpected table in test DB');
  };

  const db = {
    select: (selection: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: (expr: unknown) => {
          const filtered = () =>
            getTableRows(table).filter((row) => matchesConditions(row, expr));
          const basePromise = Promise.resolve().then(() =>
            filtered().map((row) => projectRow(row, selection)),
          );
          return Object.assign(basePromise, {
            limit: async (count: number) =>
              filtered()
                .slice(0, count)
                .map((row) => projectRow(row, selection)),
            orderBy: async () =>
              [...filtered()]
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map((row) => projectRow(row, selection)),
          });
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown> | Record<string, unknown>[]) => ({
        returning: async (selection: Record<string, unknown>) => {
          const items = Array.isArray(values) ? values : [values];
          const created: Array<TenantRow | AllowedOriginRow> = [];

          for (const item of items) {
            if (table === allowedOrigins) {
              const tenantId = item.tenantId as string;
              const origin = item.origin as string;
              const duplicate = allowedOriginRows.some(
                (row) => row.tenantId === tenantId && row.origin === origin,
              );
              if (duplicate) {
                throw Object.assign(new Error('duplicate key value'), {
                  code: '23505',
                });
              }

              const originRow: AllowedOriginRow = {
                id: (item.id as string) ?? randomUUID(),
                tenantId,
                origin,
                createdAt: (item.createdAt as Date) ?? new Date(),
              };
              allowedOriginRows.push(originRow);
              created.push(originRow);
            } else if (table === tenants) {
              const tenantRow: TenantRow = {
                id: (item.id as string) ?? randomUUID(),
                name: item.name as string,
                email: item.email as string,
                passwordHash: item.passwordHash as string,
                publicKey: item.publicKey as string,
                createdAt: new Date(),
              };
              tenantRows.push(tenantRow);
              created.push(tenantRow);
            }
          }

          return created.map((row) => projectRow(row, selection));
        },
      }),
    }),
    delete: (table: unknown) => ({
      where: (expr: unknown) => ({
        returning: async (selection: Record<string, unknown>) => {
          const list = getTableRows(table);
          const index = list.findIndex((row) => matchesConditions(row, expr));
          if (index === -1) {
            return [];
          }
          const [removed] = list.splice(index, 1);
          return [projectRow(removed, selection)];
        },
      }),
    }),
  } as unknown as DrizzleDb;

  return { db, tenantRows, allowedOriginRows };
}

async function createTestApp() {
  const { db, tenantRows, allowedOriginRows } = createInMemoryDrizzleDb();

  const moduleFixture = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            NODE_ENV: 'test',
            PORT: 3001,
            DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/test',
            REDIS_HOST: 'localhost',
            REDIS_PORT: 6379,
            JWT_SECRET: 'e2e-test-jwt-secret-key-at-least-32-chars',
            GROQ_API_KEY: 'test-groq-key',
            UPLOAD_DIR: './uploads',
          }),
        ],
      }),
      DatabaseModule,
      AuthModule,
      TenantsModule,
    ],
    providers: [
      {
        provide: APP_GUARD,
        useClass: JwtAuthGuard,
      },
    ],
  })
    .overrideProvider(DRIZZLE_DB)
    .useValue(db)
    .compile();

  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  const jwtService = moduleFixture.get(JwtService);

  async function seedTenant(email: string, name = 'Tenant') {
    const tenant: TenantRow = {
      id: randomUUID(),
      name,
      email,
      passwordHash: 'salt:hash',
      publicKey: `pk_${randomUUID().replace(/-/g, '')}`,
      createdAt: new Date(),
    };
    tenantRows.push(tenant);
    const token = await jwtService.signAsync({
      sub: tenant.id,
      email: tenant.email,
    });
    return { tenant, token };
  }

  return { app, tenantRows, allowedOriginRows, seedTenant };
}

describe('Tenants E2E', () => {
  let app: INestApplication<App>;
  let allowedOriginRows: AllowedOriginRow[];
  let seedTenant: (
    email: string,
    name?: string,
  ) => Promise<{ tenant: TenantRow; token: string }>;

  beforeEach(async () => {
    const setup = await createTestApp();
    app = setup.app;
    allowedOriginRows = setup.allowedOriginRows;
    seedTenant = setup.seedTenant;
  });

  afterEach(async () => {
    await app.close();
  });

  it('GET /tenants/widget returns publicKey and allowedOrigins newest first without tenantId', async () => {
    const { tenant: tenantA, token: tokenA } = await seedTenant('a@acme.com');
    const { tenant: tenantB } = await seedTenant('b@acme.com');

    allowedOriginRows.push(
      {
        id: randomUUID(),
        tenantId: tenantA.id,
        origin: 'https://older.example.com',
        createdAt: new Date('2026-12-01T10:00:00.000Z'),
      },
      {
        id: randomUUID(),
        tenantId: tenantA.id,
        origin: 'https://newer.example.com',
        createdAt: new Date('2026-12-07T15:00:00.000Z'),
      },
      {
        id: randomUUID(),
        tenantId: tenantB.id,
        origin: 'https://other-tenant.example.com',
        createdAt: new Date('2026-12-07T18:00:00.000Z'),
      },
    );

    const res = await request(app.getHttpServer())
      .get('/tenants/widget')
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe(200);
    expect(res.body.data.publicKey).toBe(tenantA.publicKey);
    expect(res.body.data.allowedOrigins).toHaveLength(2);
    expect(
      (res.body.data.allowedOrigins as Array<{ origin: string }>).map(
        (item) => item.origin,
      ),
    ).toEqual(['https://newer.example.com', 'https://older.example.com']);

    for (const item of res.body.data.allowedOrigins as Array<
      Record<string, unknown>
    >) {
      expect(Object.keys(item).sort()).toEqual(['createdAt', 'id', 'origin']);
      expect(item.tenantId).toBeUndefined();
    }
  });

  it('GET /tenants/widget returns 401 without JWT', async () => {
    await request(app.getHttpServer()).get('/tenants/widget').expect(401);
  });

  it('POST /tenants/allowed-origins ignores non-whitelisted tenantId or binds exclusively to JWT tenant', async () => {
    const { tenant: caller, token } = await seedTenant('caller@acme.com');
    const { tenant: victim } = await seedTenant('victim@acme.com');

    await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'https://spoof.example.com', tenantId: victim.id })
      .expect(400);

    expect(allowedOriginRows).toHaveLength(0);

    const validRes = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'https://caller.example.com' })
      .expect(201);

    expect(validRes.body.data.origin).toBe('https://caller.example.com');
    expect(allowedOriginRows).toHaveLength(1);
    expect(allowedOriginRows[0].tenantId).toBe(caller.id);

    const widgetRes = await request(app.getHttpServer())
      .get(`/tenants/widget?tenantId=${victim.id}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(widgetRes.body.data.publicKey).toBe(caller.publicKey);
  });

  it('POST /tenants/allowed-origins normalizes valid origins and returns 201', async () => {
    const { token } = await seedTenant('norm@acme.com');

    const resHttps = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: '  HTTPS://App.Example.COM:443/  ' })
      .expect(201);

    expect(resHttps.body.success).toBe(true);
    expect(resHttps.body.status).toBe(201);
    expect(resHttps.body.data).toMatchObject({
      origin: 'https://app.example.com',
    });
    expect(Object.keys(resHttps.body.data).sort()).toEqual([
      'createdAt',
      'id',
      'origin',
    ]);

    const resLocal = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'http://localhost:3000/' })
      .expect(201);

    expect(resLocal.body.data.origin).toBe('http://localhost:3000');
  });

  it('POST /tenants/allowed-origins rejects invalid origin formats with 400', async () => {
    const { token } = await seedTenant('invalid@acme.com');

    const invalidInputs = [
      '',
      `https://${'a'.repeat(250)}.com`,
      'ftp://example.com',
      'javascript:alert(1)',
      'https://*.example.com',
      'https://example.com/contato',
      'https://example.com/contato/..',
      'https://example.com/.',
      'https://example.com\\',
      'https://ex\nample.com',
      'https://example.com?a=1',
      'https://example.com#section',
      'https://user:pass@example.com',
    ];

    for (const origin of invalidInputs) {
      const res = await request(app.getHttpServer())
        .post('/tenants/allowed-origins')
        .set('Authorization', `Bearer ${token}`)
        .send({ origin })
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe(INVALID_ORIGIN_MESSAGE);
    }

    expect(allowedOriginRows).toHaveLength(0);
  });

  it('POST /tenants/allowed-origins returns 409 on duplicate origin for same tenant', async () => {
    const { token } = await seedTenant('dup@acme.com');

    await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'https://meusite.com' })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'HTTPS://MeuSite.com:443/' })
      .expect(409);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Este domínio já está cadastrado.');
    expect(allowedOriginRows).toHaveLength(1);
  });

  it('POST /tenants/allowed-origins returns 400 when tenant reaches 20 origins limit', async () => {
    const { tenant, token } = await seedTenant('limit@acme.com');

    for (let i = 1; i <= MAX_ALLOWED_ORIGINS; i += 1) {
      allowedOriginRows.push({
        id: randomUUID(),
        tenantId: tenant.id,
        origin: `https://site-${i}.example.com`,
        createdAt: new Date(),
      });
    }

    const res = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'https://site-21.example.com' })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.message).toBe('Limite máximo de 20 domínios atingido.');
    expect(allowedOriginRows).toHaveLength(MAX_ALLOWED_ORIGINS);
  });

  it('POST /tenants/allowed-origins allows two different tenants to register the same origin', async () => {
    const { tenant: tenantA, token: tokenA } = await seedTenant('t1@acme.com');
    const { tenant: tenantB, token: tokenB } = await seedTenant('t2@acme.com');

    const resA = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ origin: 'https://shared.example.com' })
      .expect(201);

    const resB = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ origin: 'https://shared.example.com' })
      .expect(201);

    expect(resA.body.data.id).not.toBe(resB.body.data.id);
    expect(allowedOriginRows).toHaveLength(2);
    expect(allowedOriginRows.map((row) => row.tenantId)).toEqual([
      tenantA.id,
      tenantB.id,
    ]);
  });

  it('DELETE /tenants/allowed-origins/:id deletes owned origin and returns 200', async () => {
    const { token } = await seedTenant('del@acme.com');

    const createdRes = await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .set('Authorization', `Bearer ${token}`)
      .send({ origin: 'https://remove-me.example.com' })
      .expect(201);

    const originId = createdRes.body.data.id as string;

    const delRes = await request(app.getHttpServer())
      .delete(`/tenants/allowed-origins/${originId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(delRes.body.success).toBe(true);
    expect(delRes.body.data).toEqual({ deleted: true });
    expect(allowedOriginRows).toHaveLength(0);
  });

  it('DELETE /tenants/allowed-origins/:id returns 400 for invalid UUID', async () => {
    const { token } = await seedTenant('baduuid@acme.com');

    await request(app.getHttpServer())
      .delete('/tenants/allowed-origins/not-a-uuid')
      .set('Authorization', `Bearer ${token}`)
      .expect(400);
  });

  it('DELETE /tenants/allowed-origins/:id returns 404 for missing or foreign tenant origin', async () => {
    const { token: tokenA } = await seedTenant('owner-a@acme.com');
    const { tenant: tenantB } = await seedTenant('owner-b@acme.com');

    const foreignId = randomUUID();
    allowedOriginRows.push({
      id: foreignId,
      tenantId: tenantB.id,
      origin: 'https://tenant-b.example.com',
      createdAt: new Date(),
    });

    const foreignRes = await request(app.getHttpServer())
      .delete(`/tenants/allowed-origins/${foreignId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);

    expect(foreignRes.body.message).toBe('Origem não encontrada.');
    expect(allowedOriginRows).toHaveLength(1);

    const missingRes = await request(app.getHttpServer())
      .delete(`/tenants/allowed-origins/${randomUUID()}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(404);

    expect(missingRes.body.message).toBe('Origem não encontrada.');
  });

  it('POST and DELETE allowed-origins return 401 without JWT', async () => {
    await request(app.getHttpServer())
      .post('/tenants/allowed-origins')
      .send({ origin: 'https://unauth.example.com' })
      .expect(401);

    await request(app.getHttpServer())
      .delete(`/tenants/allowed-origins/${randomUUID()}`)
      .expect(401);
  });
});
