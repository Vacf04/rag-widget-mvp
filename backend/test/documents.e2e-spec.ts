import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { access, mkdtemp, readdir, rm } from 'node:fs/promises';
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
import { documents, tenants } from '../src/infra/database/schema.js';
import {
  RAG_INGESTION_JOB_NAME,
  RAG_INGESTION_QUEUE,
} from '../src/infra/queues/queues.constants.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { DocumentsModule } from '../src/modules/documents/documents.module.js';
import type { DocumentStatus } from '../src/modules/documents/interfaces/document.interface.js';
import { MAX_FILE_SIZE } from '../src/modules/documents/providers/document-file.validator.js';

interface TenantRow {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  publicKey: string;
  createdAt: Date;
}

interface DocumentRow {
  id: string;
  tenantId: string;
  filename: string;
  filePath: string;
  status: DocumentStatus;
  errorMessage: string | null;
  createdAt: Date;
}

interface QueuedJob {
  name: string;
  data: { documentId: string; tenantId: string };
  opts: Record<string, unknown>;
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
  row: TenantRow | DocumentRow,
  column: string,
): unknown {
  if (column === 'id') return row.id;
  if (column === 'email' && 'email' in row) return row.email;
  if (column === 'tenant_id' && 'tenantId' in row) return row.tenantId;
  if (column === 'status' && 'status' in row) return row.status;
  return undefined;
}

function matchesConditions(
  row: TenantRow | DocumentRow,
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
  const documentRows: DocumentRow[] = [];

  const getTableRows = (table: unknown): Array<TenantRow | DocumentRow> => {
    if (table === tenants) return tenantRows;
    if (table === documents) return documentRows;
    throw new Error('Unexpected table in test DB');
  };

  const db = {
    select: (selection: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: (expr: unknown) => {
          const filtered = () =>
            getTableRows(table).filter((row) => matchesConditions(row, expr));
          return {
            limit: async (count: number) =>
              filtered()
                .slice(0, count)
                .map((row) => projectRow(row, selection)),
            orderBy: async () =>
              [...filtered()]
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .map((row) => projectRow(row, selection)),
          };
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown> | Record<string, unknown>[]) => ({
        returning: async (selection: Record<string, unknown>) => {
          const items = Array.isArray(values) ? values : [values];
          const created: Array<TenantRow | DocumentRow> = [];

          for (const item of items) {
            if (table === documents) {
              const docRow: DocumentRow = {
                id: (item.id as string) ?? randomUUID(),
                tenantId: item.tenantId as string,
                filename: item.filename as string,
                filePath: item.filePath as string,
                status: (item.status as DocumentStatus) ?? 'PENDING',
                errorMessage: (item.errorMessage as string | null) ?? null,
                createdAt: (item.createdAt as Date) ?? new Date(),
              };
              documentRows.push(docRow);
              created.push(docRow);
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
    update: (table: unknown) => ({
      set: (values: Partial<DocumentRow>) => ({
        where: (expr: unknown) => ({
          returning: async (selection: Record<string, unknown>) => {
            const target = getTableRows(table).find((row) =>
              matchesConditions(row, expr),
            );
            if (!target) {
              return [];
            }
            Object.assign(target, values);
            return [projectRow(target, selection)];
          },
        }),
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

  return { db, tenantRows, documentRows };
}

async function createTestApp(uploadDir: string) {
  const { db, tenantRows, documentRows } = createInMemoryDrizzleDb();
  const queuedJobs: QueuedJob[] = [];

  const fakeQueue = {
    add: vi
      .fn()
      .mockImplementation(
        async (
          name: string,
          data: { documentId: string; tenantId: string },
          opts: Record<string, unknown>,
        ) => {
          queuedJobs.push({ name, data, opts });
          return { id: `job-${queuedJobs.length}` };
        },
      ),
  };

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
      DatabaseModule,
      AuthModule,
      DocumentsModule,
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
    .overrideProvider(getQueueToken(RAG_INGESTION_QUEUE))
    .useValue(fakeQueue)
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

  return { app, tenantRows, documentRows, queuedJobs, fakeQueue, seedTenant };
}

describe('DocumentsController (e2e)', () => {
  let app: INestApplication<App>;
  let tempUploadDir: string;
  let documentRows: DocumentRow[];
  let queuedJobs: QueuedJob[];
  let seedTenant: (
    email: string,
    name?: string,
  ) => Promise<{ tenant: TenantRow; token: string }>;

  beforeEach(async () => {
    tempUploadDir = await mkdtemp(join(tmpdir(), 'rag-docs-e2e-'));
    const setup = await createTestApp(tempUploadDir);
    app = setup.app;
    documentRows = setup.documentRows;
    queuedJobs = setup.queuedJobs;
    seedTenant = setup.seedTenant;
  });

  afterEach(async () => {
    await app.close();
    await rm(tempUploadDir, { recursive: true, force: true });
  });

  describe('POST /documents', () => {
    it('saves files, creates PENDING documents and enqueues one job each', async () => {
      const { tenant, token } = await seedTenant('owner@acme.com');

      const res = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('Hello TXT', 'utf-8'), 'manual.txt')
        .attach('files', Buffer.from('# Hello MD', 'utf-8'), 'faq.md')
        .attach('files', Buffer.from('%PDF-1.4\nbody', 'utf-8'), 'guide.pdf')
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe(201);
      expect(res.body.data).toHaveLength(3);

      const filenames = (res.body.data as Array<{ filename: string }>).map(
        (d) => d.filename,
      );
      expect(filenames).toEqual(['manual.txt', 'faq.md', 'guide.pdf']);

      for (const doc of res.body.data as Array<Record<string, unknown>>) {
        expect(doc.status).toBe('PENDING');
        expect(doc.errorMessage).toBeNull();
        expect(doc.filePath).toBeUndefined();
        expect(doc.tenantId).toBeUndefined();
      }

      expect(documentRows).toHaveLength(3);
      for (const row of documentRows) {
        expect(row.tenantId).toBe(tenant.id);
        expect(row.filePath.startsWith(join(tempUploadDir, tenant.id))).toBe(
          true,
        );
        await expect(access(row.filePath)).resolves.toBeUndefined();
      }

      expect(queuedJobs).toHaveLength(3);
      for (let i = 0; i < 3; i += 1) {
        expect(queuedJobs[i]).toMatchObject({
          name: RAG_INGESTION_JOB_NAME,
          data: {
            documentId: documentRows[i].id,
            tenantId: tenant.id,
          },
        });
      }
    });

    it('rejects a request without files with 400', async () => {
      const { token } = await seedTenant('empty@acme.com');

      const res = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Envie ao menos um arquivo.');
      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
    });

    it('rejects more than 5 files with 400', async () => {
      const { token } = await seedTenant('six@acme.com');

      const req = request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`);

      for (let i = 1; i <= 6; i += 1) {
        req.attach('files', Buffer.from(`file ${i}`), `doc-${i}.txt`);
      }

      const res = await req.expect(400);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Envie no máximo 5 arquivos por vez.');
      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
    });

    it('rejects unsupported or fake PDF files with 400 and saves nothing', async () => {
      const { token } = await seedTenant('badtype@acme.com');

      const docxRes = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('ok text'), 'ok.txt')
        .attach('files', Buffer.from('docx bytes'), 'bad.docx')
        .expect(400);

      expect(docxRes.body.message).toBe(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      );
      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
      expect(await readdir(tempUploadDir)).toEqual([]);

      const fakePdfRes = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('ok text'), 'ok.txt')
        .attach('files', Buffer.from('NOT A PDF'), 'fake.pdf')
        .expect(400);

      expect(fakePdfRes.body.message).toBe(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      );
      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
      expect(await readdir(tempUploadDir)).toEqual([]);
    });

    it('rejects a file over 10 MB with 413', async () => {
      const { token } = await seedTenant('big@acme.com');
      const oversized = Buffer.alloc(MAX_FILE_SIZE + 1, 0x61);

      const res = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', oversized, 'huge.txt')
        .expect(413);

      expect(res.body.success).toBe(false);
      expect(res.body.message).toBe('Arquivo maior que 10 MB.');
      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
    });

    it('returns 401 without a token', async () => {
      await request(app.getHttpServer())
        .post('/documents')
        .attach('files', Buffer.from('hello'), 'unauth.txt')
        .expect(401);

      expect(documentRows).toHaveLength(0);
      expect(queuedJobs).toHaveLength(0);
    });

    it('ignores a tenantId form field and uses the JWT tenant', async () => {
      const { tenant: caller, token } = await seedTenant('caller@acme.com');
      const { tenant: victim } = await seedTenant('victim@acme.com');

      const res = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .field('tenantId', victim.id)
        .attach('files', Buffer.from('secret'), 'doc.txt')
        .expect(201);

      expect(res.body.data).toHaveLength(1);
      expect(documentRows).toHaveLength(1);
      expect(documentRows[0].tenantId).toBe(caller.id);
      expect(queuedJobs[0].data.tenantId).toBe(caller.id);
    });
  });

  describe('GET /documents', () => {
    it("returns only the caller's documents newest first without filePath or tenantId", async () => {
      const { tenant: tenantA, token: tokenA } = await seedTenant('a@acme.com');
      const { tenant: tenantB } = await seedTenant('b@acme.com');

      documentRows.push(
        {
          id: randomUUID(),
          tenantId: tenantA.id,
          filename: 'older.txt',
          filePath: '/uploads/a/older.txt',
          status: 'READY',
          errorMessage: null,
          createdAt: new Date('2026-12-01T10:00:00.000Z'),
        },
        {
          id: randomUUID(),
          tenantId: tenantA.id,
          filename: 'newer.md',
          filePath: '/uploads/a/newer.md',
          status: 'PENDING',
          errorMessage: null,
          createdAt: new Date('2026-12-04T15:00:00.000Z'),
        },
        {
          id: randomUUID(),
          tenantId: tenantB.id,
          filename: 'other-tenant.pdf',
          filePath: '/uploads/b/other.pdf',
          status: 'READY',
          errorMessage: null,
          createdAt: new Date('2026-12-04T18:00:00.000Z'),
        },
      );

      const res = await request(app.getHttpServer())
        .get('/documents')
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(2);
      expect(
        (res.body.data as Array<{ filename: string }>).map((d) => d.filename),
      ).toEqual(['newer.md', 'older.txt']);

      for (const doc of res.body.data as Array<Record<string, unknown>>) {
        expect(Object.keys(doc).sort()).toEqual([
          'createdAt',
          'errorMessage',
          'filename',
          'id',
          'status',
        ]);
        expect(doc.filePath).toBeUndefined();
        expect(doc.tenantId).toBeUndefined();
      }
    });
  });

  describe('DELETE /documents/:id', () => {
    it('deletes the document and its file', async () => {
      const { token } = await seedTenant('del@acme.com');

      const uploadRes = await request(app.getHttpServer())
        .post('/documents')
        .set('Authorization', `Bearer ${token}`)
        .attach('files', Buffer.from('bye'), 'remove-me.txt')
        .expect(201);

      const docId = uploadRes.body.data[0].id as string;
      const savedPath = documentRows[0].filePath;

      const delRes = await request(app.getHttpServer())
        .delete(`/documents/${docId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(delRes.body.success).toBe(true);
      expect(documentRows).toHaveLength(0);
      await expect(access(savedPath)).rejects.toThrow();
    });

    it('returns 200 and deletes the row even when the file is already missing on disk', async () => {
      const { tenant, token } = await seedTenant('missing-file@acme.com');
      const docId = randomUUID();
      const missingPath = join(tempUploadDir, tenant.id, `${docId}.txt`);

      documentRows.push({
        id: docId,
        tenantId: tenant.id,
        filename: 'ghost.txt',
        filePath: missingPath,
        status: 'READY',
        errorMessage: null,
        createdAt: new Date(),
      });

      await expect(access(missingPath)).rejects.toThrow();

      const res = await request(app.getHttpServer())
        .delete(`/documents/${docId}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(documentRows).toHaveLength(0);
    });

    it("returns 404 for another tenant's document", async () => {
      const { token: tokenA } = await seedTenant('owner-a@acme.com');
      const { tenant: tenantB } = await seedTenant('owner-b@acme.com');

      const otherDocId = randomUUID();
      documentRows.push({
        id: otherDocId,
        tenantId: tenantB.id,
        filename: 'b.txt',
        filePath: '/uploads/b/b.txt',
        status: 'READY',
        errorMessage: null,
        createdAt: new Date(),
      });

      const res = await request(app.getHttpServer())
        .delete(`/documents/${otherDocId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(404);

      expect(res.body.message).toBe('Documento não encontrado.');
      expect(documentRows).toHaveLength(1);
    });

    it('returns 400 for a non-UUID id', async () => {
      const { token } = await seedTenant('uuid@acme.com');

      await request(app.getHttpServer())
        .delete('/documents/not-a-uuid')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);

      await request(app.getHttpServer())
        .post('/documents/not-a-uuid/reprocess')
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    });
  });

  describe('POST /documents/:id/reprocess', () => {
    it('requeues a FAILED document as PENDING', async () => {
      const { tenant, token } = await seedTenant('retry@acme.com');
      const docId = randomUUID();

      documentRows.push({
        id: docId,
        tenantId: tenant.id,
        filename: 'failed.pdf',
        filePath: '/uploads/t/failed.pdf',
        status: 'FAILED',
        errorMessage: 'Falha ao processar o arquivo.',
        createdAt: new Date(),
      });

      const res = await request(app.getHttpServer())
        .post(`/documents/${docId}/reprocess`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        id: docId,
        filename: 'failed.pdf',
        status: 'PENDING',
        errorMessage: null,
      });
      expect(queuedJobs).toHaveLength(1);
      expect(queuedJobs[0].data).toEqual({
        documentId: docId,
        tenantId: tenant.id,
      });
    });

    it('returns 409 for a document that is not FAILED', async () => {
      const { tenant, token } = await seedTenant('conflict@acme.com');
      const docId = randomUUID();

      documentRows.push({
        id: docId,
        tenantId: tenant.id,
        filename: 'ready.txt',
        filePath: '/uploads/t/ready.txt',
        status: 'READY',
        errorMessage: null,
        createdAt: new Date(),
      });

      const res = await request(app.getHttpServer())
        .post(`/documents/${docId}/reprocess`)
        .set('Authorization', `Bearer ${token}`)
        .expect(409);

      expect(res.body.message).toBe(
        'Somente documentos com falha podem ser reprocessados.',
      );
      expect(queuedJobs).toHaveLength(0);
    });

    it("returns 404 for another tenant's document", async () => {
      const { token: tokenA } = await seedTenant('reproc-a@acme.com');
      const { tenant: tenantB } = await seedTenant('reproc-b@acme.com');
      const otherDocId = randomUUID();

      documentRows.push({
        id: otherDocId,
        tenantId: tenantB.id,
        filename: 'b-failed.txt',
        filePath: '/uploads/b/b-failed.txt',
        status: 'FAILED',
        errorMessage: 'Erro',
        createdAt: new Date(),
      });

      const res = await request(app.getHttpServer())
        .post(`/documents/${otherDocId}/reprocess`)
        .set('Authorization', `Bearer ${tokenA}`)
        .expect(404);

      expect(res.body.message).toBe('Documento não encontrado.');
      expect(queuedJobs).toHaveLength(0);
    });
  });
});
