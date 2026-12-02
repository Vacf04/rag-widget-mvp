import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import {
  DatabaseModule,
  DRIZZLE_DB,
  type DrizzleDb,
} from '../src/infra/database/database.module.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';

interface TenantRow {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  publicKey: string;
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
      if ('name' in chunk && typeof (chunk as { name: unknown }).name === 'string') {
        columnName = (chunk as { name: string }).name;
      } else if ('value' in chunk && Array.isArray((chunk as { value: unknown }).value)) {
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

function matchesConditions(row: TenantRow, expr: unknown): boolean {
  const conditions = extractSqlConditions(expr);
  return conditions.every((cond) => {
    const rowValue =
      cond.column === 'id'
        ? row.id
        : cond.column === 'email'
          ? row.email
          : undefined;
    return cond.op === '=' ? rowValue === cond.value : rowValue !== cond.value;
  });
}

function projectRow(
  row: TenantRow,
  selection: Record<string, unknown>,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(selection)) {
    if (key in row) {
      result[key] = row[key as keyof TenantRow];
    }
  }
  return result;
}

function createInMemoryDrizzleDb(): { db: DrizzleDb; rows: TenantRow[] } {
  const rows: TenantRow[] = [];

  const db = {
    select: (selection: Record<string, unknown>) => ({
      from: () => ({
        where: (expr: unknown) => ({
          limit: async (count: number) =>
            rows
              .filter((row) => matchesConditions(row, expr))
              .slice(0, count)
              .map((row) => projectRow(row, selection)),
        }),
      }),
    }),
    insert: () => ({
      values: (values: {
        name: string;
        email: string;
        passwordHash: string;
        publicKey: string;
      }) => ({
        returning: async (selection: Record<string, unknown>) => {
          if (rows.some((r) => r.email === values.email)) {
            throw Object.assign(new Error('duplicate key value'), {
              code: '23505',
            });
          }
          const created: TenantRow = {
            id: randomUUID(),
            name: values.name,
            email: values.email,
            passwordHash: values.passwordHash,
            publicKey: values.publicKey,
            createdAt: new Date(),
          };
          rows.push(created);
          return [projectRow(created, selection)];
        },
      }),
    }),
    update: () => ({
      set: (values: Partial<TenantRow>) => ({
        where: (expr: unknown) => ({
          returning: async (selection: Record<string, unknown>) => {
            const target = rows.find((row) => matchesConditions(row, expr));
            if (!target) {
              return [];
            }
            if (
              values.email &&
              rows.some((r) => r.email === values.email && r.id !== target.id)
            ) {
              throw Object.assign(new Error('duplicate key value'), {
                code: '23505',
              });
            }
            Object.assign(target, values);
            return [projectRow(target, selection)];
          },
        }),
      }),
    }),
    delete: () => ({
      where: (expr: unknown) => ({
        returning: async (selection: Record<string, unknown>) => {
          const index = rows.findIndex((row) => matchesConditions(row, expr));
          if (index === -1) {
            return [];
          }
          const [removed] = rows.splice(index, 1);
          return [projectRow(removed, selection)];
        },
      }),
    }),
  } as unknown as DrizzleDb;

  return { db, rows };
}

async function createTestApp(uploadDir: string) {
  const { db, rows } = createInMemoryDrizzleDb();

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
            UPLOAD_DIR: uploadDir,
          }),
        ],
      }),
      ThrottlerModule.forRoot({
        throttlers: [
          {
            name: 'default',
            ttl: 60_000,
            limit: 60,
          },
        ],
      }),
      DatabaseModule,
      AuthModule,
    ],
    providers: [
      {
        provide: APP_GUARD,
        useClass: ThrottlerGuard,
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
  return { app, rows, jwtService };
}

describe('AuthController (e2e)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let tempUploadDir: string;

  beforeEach(async () => {
    tempUploadDir = await mkdtemp(join(tmpdir(), 'rag-auth-e2e-'));
    const setup = await createTestApp(tempUploadDir);
    app = setup.app;
    jwtService = setup.jwtService;
  });

  afterEach(async () => {
    await app.close();
    await rm(tempUploadDir, { recursive: true, force: true });
  });

  describe('POST /auth/register', () => {
    it('creates tenant and returns 24h accessToken without cookies', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'ADMIN@Acme.com',
          password: 'password123',
        })
        .expect(201);

      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe(201);
      expect(typeof response.body.data.accessToken).toBe('string');

      const decoded = await jwtService.verifyAsync<{
        sub: string;
        email: string;
        iat: number;
        exp: number;
      }>(response.body.data.accessToken);
      expect(decoded.email).toBe('admin@acme.com');
      expect(decoded.exp - decoded.iat).toBe(86_400);
    });

    it('rejects duplicate email with generic 400 and similar response timing', async () => {
      const startFirst = performance.now();
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'owner@acme.com',
          password: 'password123',
        })
        .expect(201);
      const firstDurationMs = performance.now() - startFirst;

      const startDuplicate = performance.now();
      const duplicate = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Other Corp',
          email: 'OWNER@ACME.COM',
          password: 'password456',
        })
        .expect(400);
      const duplicateDurationMs = performance.now() - startDuplicate;

      expect(duplicate.body.success).toBe(false);
      expect(duplicate.body.status).toBe(400);
      expect(duplicate.body.message).toBe('Não foi possível concluir o cadastro');
      expect(duplicateDurationMs).toBeGreaterThanOrEqual(firstDurationMs * 0.25);
    });

    it('rejects invalid payload and unknown properties with 400', async () => {
      const shortPassword = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme',
          email: 'bad@acme.com',
          password: '123',
        })
        .expect(400);

      expect(shortPassword.body.success).toBe(false);
      expect(shortPassword.body.status).toBe(400);

      const unknownField = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme',
          email: 'valid@acme.com',
          password: 'password123',
          role: 'superadmin',
        })
        .expect(400);

      expect(unknownField.body.success).toBe(false);
      expect(unknownField.body.status).toBe(400);
    });
  });

  describe('POST /auth/login', () => {
    it('authenticates valid credentials and returns accessToken without cookies', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'login@acme.com',
          password: 'password123',
        })
        .expect(201);

      const registeredPayload = await jwtService.verifyAsync<{
        sub: string;
        email: string;
      }>(registerRes.body.data.accessToken);

      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'LOGIN@Acme.com',
          password: 'password123',
        })
        .expect(200);

      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.body.success).toBe(true);
      expect(response.body.status).toBe(200);
      expect(typeof response.body.data.accessToken).toBe('string');

      const decoded = await jwtService.verifyAsync<{
        sub: string;
        email: string;
        iat: number;
        exp: number;
      }>(response.body.data.accessToken);
      expect(decoded.sub).toBe(registeredPayload.sub);
      expect(decoded.email).toBe('login@acme.com');
      expect(decoded.exp - decoded.iat).toBe(86_400);
    });

    it('returns 401 Credenciais inválidas for invalid credentials', async () => {
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'user@acme.com',
          password: 'password123',
        })
        .expect(201);

      const wrongPass = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'user@acme.com',
          password: 'wrong-password',
        })
        .expect(401);

      expect(wrongPass.body.success).toBe(false);
      expect(wrongPass.body.message).toBe('Credenciais inválidas');

      const unknownEmail = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'unknown@acme.com',
          password: 'password123',
        })
        .expect(401);

      expect(unknownEmail.body.message).toBe('Credenciais inválidas');
    });
  });

  describe('GET /auth/me', () => {
    it('returns tenant profile without passwordHash', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'me@acme.com',
          password: 'password123',
        })
        .expect(201);

      const token = registerRes.body.data.accessToken as string;

      const meRes = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(meRes.body.success).toBe(true);
      expect(meRes.body.data).toMatchObject({
        name: 'Acme Corp',
        email: 'me@acme.com',
      });
      expect(meRes.body.data.publicKey).toMatch(/^pk_[0-9a-f]{32}$/);
      expect(meRes.body.data.passwordHash).toBeUndefined();
    });

    it('returns 401 when token is missing or invalid', async () => {
      await request(app.getHttpServer()).get('/auth/me').expect(401);

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .expect(401);
    });
  });

  describe('PUT /auth/me', () => {
    it('updates name and email without changing password', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Old Name',
          email: 'old@acme.com',
          password: 'password123',
        })
        .expect(201);

      const token = registerRes.body.data.accessToken as string;

      const updateRes = await request(app.getHttpServer())
        .put('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'New Name',
          email: 'NEW@Acme.com',
        })
        .expect(200);

      expect(updateRes.body.data).toMatchObject({
        name: 'New Name',
        email: 'new@acme.com',
      });
      expect(updateRes.body.data.passwordHash).toBeUndefined();
    });

    it('updates password when currentPassword matches', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Acme Corp',
          email: 'pass@acme.com',
          password: 'oldpassword123',
        })
        .expect(201);

      const token = registerRes.body.data.accessToken as string;

      await request(app.getHttpServer())
        .put('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'Acme Corp',
          email: 'pass@acme.com',
          currentPassword: 'oldpassword123',
          newPassword: 'newpassword456',
        })
        .expect(200);

      await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'pass@acme.com',
          password: 'newpassword456',
        })
        .expect(200);
    });

    it('rejects password change with missing or wrong currentPassword and duplicate email', async () => {
      const firstReg = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'First Corp',
          email: 'first@acme.com',
          password: 'password123',
        })
        .expect(201);

      await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Second Corp',
          email: 'second@acme.com',
          password: 'password123',
        })
        .expect(201);

      const token = firstReg.body.data.accessToken as string;

      await request(app.getHttpServer())
        .put('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'First Corp',
          email: 'first@acme.com',
          newPassword: 'newpassword456',
        })
        .expect(400);

      await request(app.getHttpServer())
        .put('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'First Corp',
          email: 'first@acme.com',
          currentPassword: 'wrong-password',
          newPassword: 'newpassword456',
        })
        .expect(401);

      const conflictRes = await request(app.getHttpServer())
        .put('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'First Corp',
          email: 'second@acme.com',
        })
        .expect(409);

      expect(conflictRes.body.message).toBe('E-mail já cadastrado');
    });
  });

  describe('DELETE /auth/me', () => {
    it('deletes tenant and rejects subsequent replay of the same JWT with 401', async () => {
      const registerRes = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          name: 'Delete Corp',
          email: 'delete@acme.com',
          password: 'password123',
        })
        .expect(201);

      const token = registerRes.body.data.accessToken as string;

      const deleteRes = await request(app.getHttpServer())
        .delete('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.data).toEqual({ deleted: true });

      await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('Rate limiting', () => {
    it('returns 429 after 5 login requests within 60 seconds', async () => {
      for (let i = 0; i < 5; i += 1) {
        await request(app.getHttpServer())
          .post('/auth/login')
          .send({
            email: 'rate@acme.com',
            password: 'password123',
          })
          .expect(401);
      }

      const throttled = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'rate@acme.com',
          password: 'password123',
        })
        .expect(429);

      expect(throttled.body.success).toBe(false);
      expect(throttled.body.status).toBe(429);
    });
  });
});
