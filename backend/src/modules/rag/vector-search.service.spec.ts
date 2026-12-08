import { describe, expect, it, vi } from 'vitest';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import { documentChunks, documents } from '../../infra/database/schema.js';
import type { EmbeddingProvider } from './providers/embedding.provider.js';
import { VectorSearchService } from './vector-search.service.js';

interface FakeDocument {
  id: string;
  tenantId: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
}

interface FakeChunk {
  id: string;
  tenantId: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
}

interface SqlCondition {
  table?: string;
  column: string;
  value: unknown;
}

function getColumnTableName(chunk: Record<string, unknown>): string | undefined {
  const table = chunk.table as Record<symbol, unknown> | undefined;
  if (!table || typeof table !== 'object') return undefined;
  for (const sym of Object.getOwnPropertySymbols(table)) {
    if (sym.toString().includes('Name') && typeof table[sym] === 'string') {
      return table[sym] as string;
    }
  }
  return undefined;
}

function extractSqlConditions(expr: unknown): SqlCondition[] {
  if (!expr || typeof expr !== 'object' || !('queryChunks' in expr)) {
    return [];
  }

  const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
  const nested = chunks.flatMap((chunk) => extractSqlConditions(chunk));

  let columnName: string | undefined;
  let tableName: string | undefined;
  let paramValue: unknown;
  let hasParam = false;

  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object') {
      const record = chunk as Record<string, unknown>;
      if ('name' in record && typeof record.name === 'string') {
        columnName = record.name;
        tableName = getColumnTableName(record);
      } else if ('value' in record && 'encoder' in record) {
        paramValue = record.value;
        hasParam = true;
      }
    }
  }

  if (columnName && hasParam) {
    return [...nested, { table: tableName, column: columnName, value: paramValue }];
  }

  return nested;
}

function extractNumericThreshold(expr: unknown): number | undefined {
  if (!expr || typeof expr !== 'object' || !('queryChunks' in expr)) {
    return undefined;
  }

  const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
  const text = chunks
    .map((c) => {
      if (c && typeof c === 'object' && 'value' in c && Array.isArray((c as { value: unknown }).value)) {
        return ((c as { value: string[] }).value).join('');
      }
      return '';
    })
    .join('');

  if (text.includes('>=')) {
    for (const chunk of chunks) {
      if (typeof chunk === 'number') {
        return chunk;
      }
      if (chunk && typeof chunk === 'object' && 'value' in chunk && typeof (chunk as { value: unknown }).value === 'number') {
        return (chunk as { value: number }).value;
      }
    }
  }

  for (const chunk of chunks) {
    const found = extractNumericThreshold(chunk);
    if (found !== undefined) return found;
  }

  return undefined;
}

function extractQueryVector(expr: unknown): number[] | undefined {
  if (typeof expr === 'string') {
    const match = expr.match(/\[[^\]]+\]/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]) as unknown;
        if (Array.isArray(parsed) && typeof parsed[0] === 'number') {
          return parsed as number[];
        }
      } catch {
        // ignore non-JSON strings
      }
    }
    return undefined;
  }

  if (!expr || typeof expr !== 'object' || !('queryChunks' in expr)) {
    return undefined;
  }

  const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
  for (const chunk of chunks) {
    if (typeof chunk === 'string') {
      const fromStr = extractQueryVector(chunk);
      if (fromStr) return fromStr;
      continue;
    }
    if (chunk && typeof chunk === 'object' && 'value' in chunk) {
      const val = (chunk as { value: unknown }).value;
      if (Array.isArray(val) && typeof val[0] === 'number') {
        return val as number[];
      }
      if (Array.isArray(val) && typeof val[0] === 'string') {
        const fromArr = extractQueryVector(val.join(''));
        if (fromArr) return fromArr;
      }
      if (typeof val === 'string') {
        const fromVal = extractQueryVector(val);
        if (fromVal) return fromVal;
      }
    }
    const nested = extractQueryVector(chunk);
    if (nested) return nested;
  }

  return undefined;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function unitVector(angleRad: number): number[] {
  const vec = Array.from({ length: 384 }, () => 0);
  vec[0] = Math.cos(angleRad);
  vec[1] = Math.sin(angleRad);
  return vec;
}

function vectorWithSimilarity(targetSimilarity: number): number[] {
  const vec = Array.from({ length: 384 }, () => 0);
  vec[0] = targetSimilarity;
  vec[1] = Math.sqrt(1 - targetSimilarity * targetSimilarity);
  return vec;
}

function flattenSqlText(expr: unknown): string {
  if (typeof expr === 'string') return expr;
  if (!expr || typeof expr !== 'object') return '';
  if ('queryChunks' in expr && Array.isArray((expr as { queryChunks: unknown[] }).queryChunks)) {
    return (expr as { queryChunks: unknown[] }).queryChunks.map(flattenSqlText).join('');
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

function createFakeDb(docs: FakeDocument[], chunks: FakeChunk[]) {
  let capturedWhereExpr: unknown;
  let capturedOrderExpr: unknown;
  let capturedLimit: number | undefined;
  let joinedDocuments = false;

  const db = {
    select: vi.fn((selection: Record<string, unknown>) => ({
      from: vi.fn((fromTable: unknown) => {
        if (fromTable !== documentChunks) {
          throw new Error('Expected query from documentChunks');
        }
        return {
          innerJoin: vi.fn((joinTable: unknown) => {
            if (joinTable === documents) {
              joinedDocuments = true;
            }
            return {
              where: vi.fn((whereExpr: unknown) => {
                capturedWhereExpr = whereExpr;
                return {
                  orderBy: vi.fn((orderExpr: unknown) => {
                    capturedOrderExpr = orderExpr;
                    return {
                      limit: vi.fn(async (limitCount: number) => {
                        capturedLimit = limitCount;

                        const conditions = extractSqlConditions(whereExpr);
                        const minSimilarity = extractNumericThreshold(whereExpr);
                        const queryVec =
                          extractQueryVector(selection.similarity) ??
                          extractQueryVector(whereExpr) ??
                          extractQueryVector(orderExpr);

                        if (!queryVec) {
                          throw new Error('Query embedding vector was not passed to cosineDistance');
                        }

                        const docMap = new Map(docs.map((d) => [d.id, d]));

                        let results = chunks
                          .map((chunk) => {
                            const doc = docMap.get(chunk.documentId);
                            if (!doc && joinedDocuments) return null;
                            const sim = cosineSimilarity(chunk.embedding, queryVec);
                            const dist = 1 - sim;
                            return { chunk, doc, similarity: sim, distance: dist };
                          })
                          .filter((item): item is NonNullable<typeof item> => item !== null);

                        for (const cond of conditions) {
                          if (cond.column === 'tenant_id') {
                            results = results.filter((r) =>
                              cond.table === 'documents'
                                ? r.doc?.tenantId === cond.value
                                : r.chunk.tenantId === cond.value,
                            );
                          }
                          if (cond.column === 'status') {
                            results = results.filter((r) => r.doc?.status === cond.value);
                          }
                        }

                        if (minSimilarity !== undefined) {
                          results = results.filter((r) => r.similarity >= minSimilarity);
                        }

                        const orderSql = flattenSqlText(orderExpr).toLowerCase();
                        if (!orderSql.includes('<=>')) {
                          throw new Error(
                            `Expected orderBy to use cosine distance (<=>), got: "${orderSql}"`,
                          );
                        }
                        if (orderSql.includes('desc')) {
                          results.sort((a, b) => b.distance - a.distance);
                        } else if (orderSql.includes('asc')) {
                          results.sort((a, b) => a.distance - b.distance);
                        } else {
                          throw new Error(
                            `Expected explicit asc/desc direction in orderBy, got: "${orderSql}"`,
                          );
                        }

                        return results.slice(0, limitCount).map((r) => ({
                          id: r.chunk.id,
                          documentId: r.chunk.documentId,
                          chunkIndex: r.chunk.chunkIndex,
                          content: r.chunk.content,
                          similarity: r.similarity,
                        }));
                      }),
                    };
                  }),
                };
              }),
            };
          }),
        };
      }),
    })),
  };

  return {
    db: db as unknown as DrizzleDb,
    getCaptured: () => ({
      whereExpr: capturedWhereExpr,
      orderExpr: capturedOrderExpr,
      limit: capturedLimit,
      joinedDocuments,
    }),
  };
}

const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = '22222222-2222-2222-2222-222222222222';
const QUERY_VECTOR = unitVector(0);

function createEmbeddingProviderMock(vector: number[] = QUERY_VECTOR) {
  return {
    embed: vi.fn().mockResolvedValue([vector]),
  } as unknown as EmbeddingProvider;
}

describe('VectorSearchService', () => {
  it('embeds query and returns at most 5 chunks ordered by distance', async () => {
    const docs: FakeDocument[] = [
      { id: 'doc-1', tenantId: TENANT_A, status: 'READY' },
    ];
    const chunks: FakeChunk[] = [
      { id: 'c-1', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 0, content: 'sim 0.60', embedding: vectorWithSimilarity(0.6) },
      { id: 'c-2', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 1, content: 'sim 0.95', embedding: vectorWithSimilarity(0.95) },
      { id: 'c-3', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 2, content: 'sim 0.40', embedding: vectorWithSimilarity(0.4) },
      { id: 'c-4', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 3, content: 'sim 0.85', embedding: vectorWithSimilarity(0.85) },
      { id: 'c-5', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 4, content: 'sim 0.75', embedding: vectorWithSimilarity(0.75) },
      { id: 'c-6', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 5, content: 'sim 0.90', embedding: vectorWithSimilarity(0.9) },
    ];

    const fake = createFakeDb(docs, chunks);
    const embeddingProvider = createEmbeddingProviderMock();
    const service = new VectorSearchService(fake.db, embeddingProvider);

    const results = await service.search(TENANT_A, '  Qual o horário de atendimento?  ');

    expect(embeddingProvider.embed).toHaveBeenCalledWith(['Qual o horário de atendimento?']);
    expect(fake.getCaptured().limit).toBe(5);
    expect(results).toHaveLength(5);
    expect(results.map((r) => r.id)).toEqual(['c-2', 'c-6', 'c-4', 'c-5', 'c-1']);
    expect(results[0]).toMatchObject({
      id: 'c-2',
      documentId: 'doc-1',
      chunkIndex: 1,
      content: 'sim 0.95',
    });
    expect(results[0].similarity).toBeCloseTo(0.95, 5);
  });

  it('filters by tenantId and READY document status', async () => {
    const docs: FakeDocument[] = [
      { id: 'doc-a-ready', tenantId: TENANT_A, status: 'READY' },
      { id: 'doc-a-pending', tenantId: TENANT_A, status: 'PENDING' },
      { id: 'doc-a-failed', tenantId: TENANT_A, status: 'FAILED' },
      { id: 'doc-b-ready', tenantId: TENANT_B, status: 'READY' },
    ];
    const chunks: FakeChunk[] = [
      { id: 'c-a-ready', tenantId: TENANT_A, documentId: 'doc-a-ready', chunkIndex: 0, content: 'Tenant A ready', embedding: vectorWithSimilarity(0.8) },
      { id: 'c-a-pending', tenantId: TENANT_A, documentId: 'doc-a-pending', chunkIndex: 0, content: 'Tenant A pending', embedding: vectorWithSimilarity(0.99) },
      { id: 'c-a-failed', tenantId: TENANT_A, documentId: 'doc-a-failed', chunkIndex: 0, content: 'Tenant A failed', embedding: vectorWithSimilarity(0.99) },
      { id: 'c-b-ready', tenantId: TENANT_B, documentId: 'doc-b-ready', chunkIndex: 0, content: 'Tenant B ready', embedding: vectorWithSimilarity(0.99) },
    ];

    const fake = createFakeDb(docs, chunks);
    const embeddingProvider = createEmbeddingProviderMock();
    const service = new VectorSearchService(fake.db, embeddingProvider);

    const results = await service.search(TENANT_A, 'política de reembolso');

    expect(fake.getCaptured().joinedDocuments).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      id: 'c-a-ready',
      documentId: 'doc-a-ready',
      content: 'Tenant A ready',
    });
  });

  it('excludes chunks with similarity below 0.18', async () => {
    const docs: FakeDocument[] = [
      { id: 'doc-1', tenantId: TENANT_A, status: 'READY' },
    ];
    const chunks: FakeChunk[] = [
      { id: 'c-above', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 0, content: 'above threshold', embedding: vectorWithSimilarity(0.5) },
      { id: 'c-exact', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 1, content: 'exact threshold', embedding: vectorWithSimilarity(0.18) },
      { id: 'c-below', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 2, content: 'below threshold', embedding: vectorWithSimilarity(0.17) },
    ];

    const fake = createFakeDb(docs, chunks);
    const embeddingProvider = createEmbeddingProviderMock();
    const service = new VectorSearchService(fake.db, embeddingProvider);

    const results = await service.search(TENANT_A, 'suporte técnico');

    expect(results.map((r) => r.id)).toEqual(['c-above', 'c-exact']);
  });

  it('returns empty array when no chunks match', async () => {
    const docs: FakeDocument[] = [
      { id: 'doc-1', tenantId: TENANT_A, status: 'READY' },
    ];
    const chunks: FakeChunk[] = [
      { id: 'c-low', tenantId: TENANT_A, documentId: 'doc-1', chunkIndex: 0, content: 'unrelated', embedding: vectorWithSimilarity(0.1) },
    ];

    const fake = createFakeDb(docs, chunks);
    const embeddingProvider = createEmbeddingProviderMock();
    const service = new VectorSearchService(fake.db, embeddingProvider);

    const results = await service.search(TENANT_A, 'assunto inexistente');

    expect(results).toEqual([]);
  });

  it('returns empty array without calling embeddingProvider when query is blank', async () => {
    const fake = createFakeDb([], []);
    const embeddingProvider = createEmbeddingProviderMock();
    const service = new VectorSearchService(fake.db, embeddingProvider);

    const results = await service.search(TENANT_A, '   \n\t  ');

    expect(results).toEqual([]);
    expect(embeddingProvider.embed).not.toHaveBeenCalled();
  });
});
