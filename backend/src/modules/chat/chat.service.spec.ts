import { ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import type { VectorSearchChunk } from '../rag/interfaces/vector-search.interface.js';
import type { VectorSearchService } from '../rag/vector-search.service.js';
import { ChatService } from './chat.service.js';
import { NO_CONTEXT_FALLBACK_MESSAGE } from './utils/rag-prompt.js';

const TENANT_ID = '11111111-1111-1111-1111-111111111111';
const CONVERSATION_ID = '22222222-2222-2222-2222-222222222222';
const PUBLIC_KEY = 'pk_acme_123';

function flattenSqlText(expr: unknown): string {
  if (typeof expr === 'string') return expr;
  if (!expr || typeof expr !== 'object') return '';
  if (
    'queryChunks' in expr &&
    Array.isArray((expr as { queryChunks: unknown[] }).queryChunks)
  ) {
    return (expr as { queryChunks: unknown[] }).queryChunks
      .map(flattenSqlText)
      .join('');
  }
  if ('value' in expr) {
    const val = (expr as { value: unknown }).value;
    if (Array.isArray(val) && val.every((item) => typeof item === 'string')) {
      return val.join('');
    }
    if (typeof val === 'string') return val;
  }
  return '';
}

function createDbMock(config: {
  selectQueue?: unknown[][];
  insertReturning?: unknown[];
  txInsertReturningQueue?: unknown[][];
}) {
  const selectQueue = [...(config.selectQueue ?? [])];
  const txInsertReturningQueue = [...(config.txInsertReturningQueue ?? [])];
  const txInsertedValues: unknown[] = [];
  const txUpdatedValues: unknown[] = [];
  const capturedOrderBys: string[] = [];
  const capturedLimits: number[] = [];

  const nextSelectResult = () => selectQueue.shift() ?? [];

  const makeSelectChain = () => {
    const result = nextSelectResult();
    const promise = Promise.resolve(result);
    const chain = Object.assign(promise, {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockImplementation((...args: unknown[]) => {
        capturedOrderBys.push(
          args.map((arg) => flattenSqlText(arg).toLowerCase()).join(', '),
        );
        return chain;
      }),
      limit: vi.fn().mockImplementation((n: number) => {
        capturedLimits.push(n);
        return Promise.resolve(result.slice(0, n));
      }),
    });
    return chain;
  };

  const onConflictDoNothing = vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(config.insertReturning ?? []),
  });

  const insert = vi.fn().mockReturnValue({
    values: vi.fn().mockReturnValue({
      onConflictDoNothing,
    }),
  });

  const tx = {
    insert: vi.fn().mockReturnValue({
      values: vi.fn().mockImplementation((value: unknown) => {
        txInsertedValues.push(value);
        const returningResult = txInsertReturningQueue.shift() ?? [];
        return Object.assign(Promise.resolve(), {
          returning: vi.fn().mockResolvedValue(returningResult),
        });
      }),
    }),
    update: vi.fn().mockReturnValue({
      set: vi.fn().mockImplementation((value: unknown) => {
        txUpdatedValues.push(value);
        return {
          where: vi.fn().mockResolvedValue(undefined),
        };
      }),
    }),
  };

  const transaction = vi
    .fn()
    .mockImplementation(
      async (callback: (trx: typeof tx) => Promise<unknown>) => callback(tx),
    );

  const db = {
    select: vi.fn().mockImplementation(() => makeSelectChain()),
    insert,
    transaction,
  } as unknown as DrizzleDb;

  return {
    db,
    onConflictDoNothing,
    transaction,
    txInsertedValues,
    txUpdatedValues,
    capturedOrderBys,
    capturedLimits,
  };
}

describe('ChatService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns public widget config with only tenantName and allowedOrigins', async () => {
    const { db } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [
          { origin: 'https://acme.com' },
          { origin: 'http://localhost:3000' },
        ],
      ],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const result = await service.getPublicWidgetConfig(PUBLIC_KEY);

    expect(result).toEqual({
      tenantName: 'Acme Corp',
      allowedOrigins: ['https://acme.com', 'http://localhost:3000'],
    });
    expect(Object.keys(result).sort()).toEqual([
      'allowedOrigins',
      'tenantName',
    ]);
  });

  it('throws NotFoundException when publicKey does not exist', async () => {
    const { db } = createDbMock({
      selectQueue: [[]],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    await expect(
      service.getPublicWidgetConfig('pk_unknown'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('throws ForbiddenException and logs warning when Origin header is missing', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const { db } = createDbMock({
      selectQueue: [[{ id: TENANT_ID, name: 'Acme Corp' }]],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    await expect(
      service.getVisitorHistory(PUBLIC_KEY, undefined, 'visitor-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('throws ForbiddenException and logs warning when Origin is not in allowed_origins', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const { db } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://allowed.example.com' }],
      ],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    await expect(
      service.getVisitorHistory(
        PUBLIC_KEY,
        'https://evil.example.com',
        'visitor-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('returns empty message list when visitor has no conversation yet', async () => {
    const { db } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://acme.com' }],
        [],
      ],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const result = await service.getVisitorHistory(
      PUBLIC_KEY,
      'https://acme.com',
      'visitor-new',
    );

    expect(result).toEqual({
      conversationId: null,
      tenantName: 'Acme Corp',
      messages: [],
    });
  });

  it('returns chronological visitor messages when conversation exists', async () => {
    const createdAt1 = new Date('2026-12-08T10:00:00.000Z');
    const createdAt2 = new Date('2026-12-08T10:00:05.000Z');
    const { db } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://acme.com' }],
        [{ id: CONVERSATION_ID }],
        [
          { id: 'm1', role: 'user', content: 'Oi', createdAt: createdAt1 },
          {
            id: 'm2',
            role: 'assistant',
            content: 'Olá! Como posso ajudar?',
            createdAt: createdAt2,
          },
        ],
      ],
    });
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const result = await service.getVisitorHistory(
      PUBLIC_KEY,
      'https://acme.com',
      'visitor-1',
    );

    expect(result).toEqual({
      conversationId: CONVERSATION_ID,
      tenantName: 'Acme Corp',
      messages: [
        { id: 'm1', role: 'user', content: 'Oi', createdAt: createdAt1 },
        {
          id: 'm2',
          role: 'assistant',
          content: 'Olá! Como posso ajudar?',
          createdAt: createdAt2,
        },
      ],
    });
  });

  it('returns fallback mode when vector search finds zero chunks', async () => {
    const { db } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://acme.com' }],
      ],
      insertReturning: [{ id: CONVERSATION_ID }],
    });
    const vectorSearch = {
      search: vi.fn().mockResolvedValue([]),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const prepared = await service.prepareWidgetReply(
      PUBLIC_KEY,
      'https://acme.com',
      { visitorId: 'visitor-1', message: 'Qual o preço?' },
    );

    expect(prepared).toEqual({
      mode: 'fallback',
      tenantId: TENANT_ID,
      conversationId: CONVERSATION_ID,
      userMessage: 'Qual o preço?',
      fallbackContent: NO_CONTEXT_FALLBACK_MESSAGE,
    });
    expect(vectorSearch.search).toHaveBeenCalledWith(
      TENANT_ID,
      'Qual o preço?',
    );
  });

  it('resolves existing conversation via select when upsert hits unique conflict', async () => {
    const { db, onConflictDoNothing } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://acme.com' }],
        [{ id: CONVERSATION_ID }],
      ],
      insertReturning: [],
    });
    const vectorSearch = {
      search: vi.fn().mockResolvedValue([]),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const prepared = await service.prepareWidgetReply(
      PUBLIC_KEY,
      'https://acme.com',
      { visitorId: 'visitor-race', message: 'Olá' },
    );

    expect(onConflictDoNothing).toHaveBeenCalledTimes(1);
    expect(prepared.conversationId).toBe(CONVERSATION_ID);
  });

  it('prepares LLM reply with grounded prompt and last 6 history messages', async () => {
    const recentDesc = [
      { role: 'assistant' as const, content: 'Resp 4' },
      { role: 'user' as const, content: 'Perg 4' },
      { role: 'assistant' as const, content: 'Resp 3' },
      { role: 'user' as const, content: 'Perg 3' },
      { role: 'assistant' as const, content: 'Resp 2' },
      { role: 'user' as const, content: 'Perg 2' },
      { role: 'assistant' as const, content: 'Resp 1' },
      { role: 'user' as const, content: 'Perg 1' },
    ];
    const chunks: VectorSearchChunk[] = [
      {
        id: 'c1',
        documentId: 'd1',
        chunkIndex: 0,
        content: 'O suporte funciona 24 horas por dia.',
        similarity: 0.92,
      },
    ];
    const { db, capturedOrderBys, capturedLimits } = createDbMock({
      selectQueue: [
        [{ id: TENANT_ID, name: 'Acme Corp' }],
        [{ origin: 'https://acme.com' }],
        recentDesc,
      ],
      insertReturning: [{ id: CONVERSATION_ID }],
    });
    const vectorSearch = {
      search: vi.fn().mockResolvedValue(chunks),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const prepared = await service.prepareWidgetReply(
      PUBLIC_KEY,
      'https://acme.com',
      { visitorId: 'visitor-1', message: 'Qual o horário do suporte?' },
    );

    expect(capturedLimits).toContain(6);
    expect(capturedOrderBys.some((sqlText) => sqlText.includes('desc'))).toBe(
      true,
    );
    expect(prepared.mode).toBe('llm');
    if (prepared.mode === 'llm') {
      expect(prepared.tenantId).toBe(TENANT_ID);
      expect(prepared.conversationId).toBe(CONVERSATION_ID);
      expect(prepared.userMessage).toBe('Qual o horário do suporte?');
      expect(prepared.systemPrompt).toContain(
        'O suporte funciona 24 horas por dia.',
      );
      expect(prepared.history).toEqual([
        { role: 'user', content: 'Perg 2' },
        { role: 'assistant', content: 'Resp 2' },
        { role: 'user', content: 'Perg 3' },
        { role: 'assistant', content: 'Resp 3' },
        { role: 'user', content: 'Perg 4' },
        { role: 'assistant', content: 'Resp 4' },
      ]);
      expect(prepared.history).toHaveLength(6);
    }
  });

  it('persists user and assistant messages and updates conversation timestamp', async () => {
    const assistantMsgId = '33333333-3333-3333-3333-333333333333';
    const { db, transaction, txInsertedValues, txUpdatedValues } = createDbMock(
      {
        txInsertReturningQueue: [
          [],
          [{ id: assistantMsgId, content: 'Resposta final' }],
        ],
      },
    );
    const vectorSearch = {
      search: vi.fn(),
    } as unknown as VectorSearchService;
    const service = new ChatService(db, vectorSearch);

    const persisted = await service.persistMessagePair({
      tenantId: TENANT_ID,
      conversationId: CONVERSATION_ID,
      userContent: 'Pergunta do visitante',
      assistantContent: 'Resposta final',
    });

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(txInsertedValues).toHaveLength(2);
    expect(txInsertedValues[0]).toMatchObject({
      tenantId: TENANT_ID,
      conversationId: CONVERSATION_ID,
      role: 'user',
      content: 'Pergunta do visitante',
    });
    expect(txInsertedValues[1]).toMatchObject({
      tenantId: TENANT_ID,
      conversationId: CONVERSATION_ID,
      role: 'assistant',
      content: 'Resposta final',
    });
    expect(txUpdatedValues).toHaveLength(1);
    expect(
      (txUpdatedValues[0] as { updatedAt: Date }).updatedAt,
    ).toBeInstanceOf(Date);
    expect(persisted).toEqual({
      conversationId: CONVERSATION_ID,
      messageId: assistantMsgId,
      content: 'Resposta final',
    });
  });
});
