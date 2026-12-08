import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';
import { vi } from 'vitest';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter.js';
import { AiModule } from '../src/infra/ai/ai.module.js';
import type { StreamChatInput } from '../src/infra/ai/interfaces/llm.interface.js';
import { LlmProvider } from '../src/infra/ai/llm.provider.js';
import {
  DatabaseModule,
  DRIZZLE_DB,
  type DrizzleDb,
} from '../src/infra/database/database.module.js';
import {
  allowedOrigins,
  conversations,
  messages,
  tenants,
} from '../src/infra/database/schema.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { JwtAuthGuard } from '../src/modules/auth/guards/jwt-auth.guard.js';
import { ChatController } from '../src/modules/chat/chat.controller.js';
import { ChatService } from '../src/modules/chat/chat.service.js';
import type { WidgetSseEvent } from '../src/modules/chat/interfaces/chat.interface.js';
import { NO_CONTEXT_FALLBACK_MESSAGE } from '../src/modules/chat/utils/rag-prompt.js';
import type { VectorSearchChunk } from '../src/modules/rag/interfaces/vector-search.interface.js';
import { VectorSearchService } from '../src/modules/rag/vector-search.service.js';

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

interface ConversationRow {
  id: string;
  tenantId: string;
  visitorId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MessageRow {
  id: string;
  conversationId: string;
  tenantId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: Date;
}

type AnyRow = TenantRow | AllowedOriginRow | ConversationRow | MessageRow;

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

function isDescendingOrder(orderExpr: unknown): boolean {
  if (!orderExpr || typeof orderExpr !== 'object' || !('queryChunks' in orderExpr)) {
    return false;
  }
  const chunks = (orderExpr as { queryChunks: unknown[] }).queryChunks;
  return chunks.some((chunk) => {
    if (
      chunk &&
      typeof chunk === 'object' &&
      'value' in chunk &&
      Array.isArray((chunk as { value: unknown }).value)
    ) {
      return (chunk as { value: string[] }).value
        .join('')
        .toLowerCase()
        .includes('desc');
    }
    return false;
  });
}

function getFieldValue(row: AnyRow, column: string): unknown {
  if (column === 'id') return row.id;
  if (column === 'public_key' && 'publicKey' in row) return row.publicKey;
  if (column === 'tenant_id' && 'tenantId' in row) return row.tenantId;
  if (column === 'origin' && 'origin' in row) return row.origin;
  if (column === 'visitor_id' && 'visitorId' in row) return row.visitorId;
  if (column === 'conversation_id' && 'conversationId' in row) {
    return row.conversationId;
  }
  return undefined;
}

function matchesConditions(row: AnyRow, expr: unknown): boolean {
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
  const conversationRows: ConversationRow[] = [];
  const messageRows: MessageRow[] = [];

  const getTableRows = (table: unknown): AnyRow[] => {
    if (table === tenants) return tenantRows;
    if (table === allowedOrigins) return allowedOriginRows;
    if (table === conversations) return conversationRows;
    if (table === messages) return messageRows;
    throw new Error('Unexpected table in chat E2E test DB');
  };

  const sortRows = (
    table: unknown,
    rows: AnyRow[],
    descending: boolean,
  ): AnyRow[] =>
    [...rows].sort((a, b) => {
      if (table === allowedOrigins && 'origin' in a && 'origin' in b) {
        return descending
          ? b.origin.localeCompare(a.origin)
          : a.origin.localeCompare(b.origin);
      }
      const diff = a.createdAt.getTime() - b.createdAt.getTime();
      if (diff !== 0) {
        return descending ? -diff : diff;
      }
      return descending ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id);
    });

  const db = {
    select: (selection: Record<string, unknown>) => ({
      from: (table: unknown) => ({
        where: (expr: unknown) => {
          const filtered = () =>
            getTableRows(table).filter((row) => matchesConditions(row, expr));
          const makeOrderResult = (ordered: AnyRow[]) => {
            const mapped = ordered.map((row) => projectRow(row, selection));
            return Object.assign(Promise.resolve(mapped), {
              limit: async (count: number) => mapped.slice(0, count),
            });
          };
          const basePromise = Promise.resolve().then(() =>
            filtered().map((row) => projectRow(row, selection)),
          );
          return Object.assign(basePromise, {
            limit: async (count: number) =>
              filtered()
                .slice(0, count)
                .map((row) => projectRow(row, selection)),
            orderBy: (...orderExprs: unknown[]) => {
              const descOrder = orderExprs.some((orderExpr) =>
                isDescendingOrder(orderExpr),
              );
              return makeOrderResult(sortRows(table, filtered(), descOrder));
            },
          });
        },
      }),
    }),
    insert: (table: unknown) => ({
      values: (value: Record<string, unknown>) => {
        const insertOne = (ignoreConflict: boolean): AnyRow[] => {
          if (table === conversations) {
            const tenantId = value.tenantId as string;
            const visitorId = value.visitorId as string;
            const existing = conversationRows.find(
              (row) => row.tenantId === tenantId && row.visitorId === visitorId,
            );
            if (existing) {
              if (ignoreConflict) {
                return [];
              }
              throw Object.assign(new Error('duplicate conversation'), {
                code: '23505',
              });
            }
            const now = new Date();
            const row: ConversationRow = {
              id: (value.id as string) ?? randomUUID(),
              tenantId,
              visitorId,
              createdAt: now,
              updatedAt: now,
            };
            conversationRows.push(row);
            return [row];
          }

          if (table === messages) {
            const row: MessageRow = {
              id: (value.id as string) ?? randomUUID(),
              conversationId: value.conversationId as string,
              tenantId: value.tenantId as string,
              role: value.role as 'user' | 'assistant',
              content: value.content as string,
              createdAt: (value.createdAt as Date) ?? new Date(),
            };
            messageRows.push(row);
            return [row];
          }

          throw new Error('Unexpected insert table in chat E2E test DB');
        };

        if (table === conversations) {
          return {
            onConflictDoNothing: () => ({
              returning: async (selection: Record<string, unknown>) =>
                insertOne(true).map((row) => projectRow(row, selection)),
            }),
          };
        }

        const inserted = insertOne(false);
        return Object.assign(Promise.resolve(inserted), {
          returning: async (selection: Record<string, unknown>) =>
            inserted.map((row) => projectRow(row, selection)),
        });
      },
    }),
    update: (table: unknown) => ({
      set: (patch: Record<string, unknown>) => ({
        where: async (expr: unknown) => {
          const rows = getTableRows(table);
          for (const row of rows) {
            if (matchesConditions(row, expr)) {
              Object.assign(row, patch);
            }
          }
        },
      }),
    }),
    transaction: async <T>(callback: (tx: DrizzleDb) => Promise<T>) =>
      callback(db as unknown as DrizzleDb),
  };

  return {
    db: db as unknown as DrizzleDb,
    tenantRows,
    allowedOriginRows,
    conversationRows,
    messageRows,
  };
}

function parseSseBody(rawBody: string): WidgetSseEvent[] {
  const frames = rawBody
    .split('\n\n')
    .map((frame) => frame.trim())
    .filter((frame) => frame.length > 0);

  return frames.map((frame) => {
    const dataLine = frame
      .split('\n')
      .find((line) => line.startsWith('data:'));
    if (!dataLine) {
      throw new Error(`Missing data line in SSE frame: ${frame}`);
    }
    return JSON.parse(dataLine.slice('data:'.length).trim()) as WidgetSseEvent;
  });
}

async function createTestApp() {
  const store = createInMemoryDrizzleDb();

  const vectorSearchMock = {
    search: vi.fn<
      (tenantId: string, query: string) => Promise<VectorSearchChunk[]>
    >(),
  };

  const llmProviderMock = {
    streamChat: vi.fn<(input: StreamChatInput) => AsyncIterable<string>>(),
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
            GROQ_MODEL: 'llama-3.1-8b-instant',
            UPLOAD_DIR: './uploads',
          }),
        ],
      }),
      ThrottlerModule.forRoot({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 60 }],
      }),
      DatabaseModule,
      AiModule,
      AuthModule,
    ],
    controllers: [ChatController],
    providers: [
      ChatService,
      {
        provide: VectorSearchService,
        useValue: vectorSearchMock,
      },
      {
        provide: APP_GUARD,
        useClass: ThrottlerGuard,
      },
      {
        provide: APP_GUARD,
        useClass: JwtAuthGuard,
      },
    ],
  })
    .overrideProvider(DRIZZLE_DB)
    .useValue(store.db)
    .overrideProvider(LlmProvider)
    .useValue(llmProviderMock)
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

  function seedTenantWithOrigin(name: string, origin?: string) {
    const tenant: TenantRow = {
      id: randomUUID(),
      name,
      email: `${randomUUID()}@acme.com`,
      passwordHash: 'salt:hash',
      publicKey: `pk_${randomUUID().replace(/-/g, '')}`,
      createdAt: new Date(),
    };
    store.tenantRows.push(tenant);

    if (origin) {
      store.allowedOriginRows.push({
        id: randomUUID(),
        tenantId: tenant.id,
        origin,
        createdAt: new Date(),
      });
    }

    return tenant;
  }

  return {
    app,
    store,
    vectorSearchMock,
    llmProviderMock,
    seedTenantWithOrigin,
  };
}

describe('Widget Chat (e2e)', () => {
  let app: INestApplication<App>;
  let store: ReturnType<typeof createInMemoryDrizzleDb>;
  let vectorSearchMock: {
    search: ReturnType<
      typeof vi.fn<
        (tenantId: string, query: string) => Promise<VectorSearchChunk[]>
      >
    >;
  };
  let llmProviderMock: {
    streamChat: ReturnType<
      typeof vi.fn<(input: StreamChatInput) => AsyncIterable<string>>
    >;
  };
  let seedTenantWithOrigin: (name: string, origin?: string) => TenantRow;

  beforeEach(async () => {
    const setup = await createTestApp();
    app = setup.app;
    store = setup.store;
    vectorSearchMock = setup.vectorSearchMock;
    llmProviderMock = setup.llmProviderMock;
    seedTenantWithOrigin = setup.seedTenantWithOrigin;
  });

  afterEach(async () => {
    await app.close();
  });

  it('streams RAG-grounded answer as SSE delta and done events', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');
    vectorSearchMock.search.mockResolvedValue([
      {
        id: 'chunk-1',
        documentId: 'doc-1',
        chunkIndex: 0,
        content: 'Atendemos de segunda a sexta, das 9h às 18h.',
        similarity: 0.91,
      },
    ]);
    llmProviderMock.streamChat.mockReturnValue(
      (async function* () {
        yield 'Nosso atendimento ';
        yield 'é de segunda a sexta, das 9h às 18h.';
      })(),
    );

    const res = await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({
        visitorId: 'visitor-1',
        message: 'Qual o horário de atendimento?',
      })
      .expect(200);

    expect(res.headers['content-type']).toContain('text/event-stream');
    const events = parseSseBody(res.text);
    expect(events).toHaveLength(3);
    expect(events[0]).toEqual({ type: 'delta', text: 'Nosso atendimento ' });
    expect(events[1]).toEqual({
      type: 'delta',
      text: 'é de segunda a sexta, das 9h às 18h.',
    });
    expect(events[2]).toMatchObject({
      type: 'done',
      content: 'Nosso atendimento é de segunda a sexta, das 9h às 18h.',
    });

    expect(store.conversationRows).toHaveLength(1);
    expect(store.messageRows).toHaveLength(2);
    expect(store.messageRows.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('streams fixed fallback without calling LLM when no chunks match', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');
    vectorSearchMock.search.mockResolvedValue([]);

    const res = await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({
        visitorId: 'visitor-fallback',
        message: 'Vocês vendem foguetes?',
      })
      .expect(200);

    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(llmProviderMock.streamChat).not.toHaveBeenCalled();

    const events = parseSseBody(res.text);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({
      type: 'delta',
      text: NO_CONTEXT_FALLBACK_MESSAGE,
    });
    expect(events[1]).toMatchObject({
      type: 'done',
      content: NO_CONTEXT_FALLBACK_MESSAGE,
    });

    expect(store.messageRows).toHaveLength(2);
    expect(store.messageRows[1].content).toBe(NO_CONTEXT_FALLBACK_MESSAGE);
  });

  it('returns chronological visitor history and empty list for new visitor', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');

    const emptyRes = await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/messages`)
      .query({ visitorId: 'visitor-new' })
      .set('Origin', 'https://acme.com')
      .expect(200);

    expect(emptyRes.body.success).toBe(true);
    expect(emptyRes.body.data).toEqual({
      conversationId: null,
      tenantName: 'Acme Corp',
      messages: [],
    });

    vectorSearchMock.search.mockResolvedValue([]);
    await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({ visitorId: 'visitor-new', message: 'Primeira pergunta' })
      .expect(200);

    const historyRes = await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/messages`)
      .query({ visitorId: 'visitor-new' })
      .set('Origin', 'https://acme.com')
      .expect(200);

    expect(historyRes.body.success).toBe(true);
    expect(historyRes.body.data.tenantName).toBe('Acme Corp');
    expect(historyRes.body.data.conversationId).toBeTruthy();
    expect(historyRes.body.data.messages).toHaveLength(2);
    expect(historyRes.body.data.messages[0]).toMatchObject({
      role: 'user',
      content: 'Primeira pergunta',
    });
    expect(historyRes.body.data.messages[1]).toMatchObject({
      role: 'assistant',
      content: NO_CONTEXT_FALLBACK_MESSAGE,
    });
  });

  it('returns public widget config without sensitive tenant fields', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');
    store.allowedOriginRows.push({
      id: randomUUID(),
      tenantId: tenant.id,
      origin: 'http://localhost:3000',
      createdAt: new Date(),
    });

    const res = await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/config`)
      .expect(200);

    expect(res.body.success).toBe(true);
    expect(res.body.data).toEqual({
      tenantName: 'Acme Corp',
      allowedOrigins: ['http://localhost:3000', 'https://acme.com'],
    });
    expect(Object.keys(res.body.data).sort()).toEqual([
      'allowedOrigins',
      'tenantName',
    ]);
    expect(res.body.data.tenantId).toBeUndefined();
    expect(res.body.data.email).toBeUndefined();
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  it('returns 404 for unknown publicKey', async () => {
    const configRes = await request(app.getHttpServer())
      .get('/chat/widget/pk_nonexistent/config')
      .expect(404);
    expect(configRes.body.success).toBe(false);

    const messagesRes = await request(app.getHttpServer())
      .get('/chat/widget/pk_nonexistent/messages')
      .query({ visitorId: 'visitor-1' })
      .set('Origin', 'https://acme.com')
      .expect(404);
    expect(messagesRes.body.success).toBe(false);

    const postRes = await request(app.getHttpServer())
      .post('/chat/widget/pk_nonexistent/messages')
      .set('Origin', 'https://acme.com')
      .send({ visitorId: 'visitor-1', message: 'Oi' })
      .expect(404);
    expect(postRes.body.success).toBe(false);
  });

  it('returns 403 when Origin header is missing or not allowed', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');

    const missingGet = await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/messages`)
      .query({ visitorId: 'visitor-1' })
      .expect(403);
    expect(missingGet.body.success).toBe(false);

    const unlistedPost = await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://evil.example.com')
      .send({ visitorId: 'visitor-1', message: 'Oi' })
      .expect(403);
    expect(unlistedPost.body.success).toBe(false);
    expect(store.messageRows).toHaveLength(0);
  });

  it('applies widget rate limit metadata on public endpoints', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');

    const limit = Reflect.getMetadata('THROTTLER:LIMITdefault', ChatController);
    const ttl = Reflect.getMetadata('THROTTLER:TTLdefault', ChatController);

    expect(limit).toBe(300);
    expect(ttl).toBe(60_000);

    await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/config`)
      .expect(200);
  });

  it('emits SSE error without persisting partial assistant message on LLM failure', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');
    vectorSearchMock.search.mockResolvedValue([
      {
        id: 'chunk-1',
        documentId: 'doc-1',
        chunkIndex: 0,
        content: 'Conteúdo da base de conhecimento.',
        similarity: 0.88,
      },
    ]);
    llmProviderMock.streamChat.mockReturnValue(
      (async function* () {
        yield 'Resposta parcial...';
        throw new Error('Groq upstream 503');
      })(),
    );

    const res = await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({ visitorId: 'visitor-err', message: 'Me explique isso' })
      .expect(200);

    expect(res.headers['content-type']).toContain('text/event-stream');
    const events = parseSseBody(res.text);
    expect(events).toEqual([
      { type: 'delta', text: 'Resposta parcial...' },
      {
        type: 'error',
        message:
          'Não foi possível gerar uma resposta no momento. Tente novamente.',
      },
    ]);
    expect(store.messageRows).toHaveLength(0);
  });

  it('returns 400 for blank or oversized message and visitorId', async () => {
    const tenant = seedTenantWithOrigin('Acme Corp', 'https://acme.com');

    await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({ visitorId: 'visitor-1', message: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/chat/widget/${tenant.publicKey}/messages`)
      .set('Origin', 'https://acme.com')
      .send({ visitorId: 'visitor-1', message: 'a'.repeat(2001) })
      .expect(400);

    await request(app.getHttpServer())
      .get(`/chat/widget/${tenant.publicKey}/messages`)
      .query({ visitorId: '   ' })
      .set('Origin', 'https://acme.com')
      .expect(400);
  });
});
