import { UnrecoverableError } from 'bullmq';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import { documentChunks, documents } from '../../infra/database/schema.js';
import type { DocumentStorageProvider } from '../documents/providers/document-storage.provider.js';
import { IngestionService } from './ingestion.service.js';
import type { EmbeddingProvider } from './providers/embedding.provider.js';
import type { TextExtractorProvider } from './providers/text-extractor.provider.js';

interface SqlCondition {
  column: string;
  value: unknown;
}

function extractSqlConditions(expr: unknown): SqlCondition[] {
  if (!expr || typeof expr !== 'object' || !('queryChunks' in expr)) {
    return [];
  }

  const chunks = (expr as { queryChunks: unknown[] }).queryChunks;
  const nested = chunks.flatMap((chunk) => extractSqlConditions(chunk));

  let columnName: string | undefined;
  let paramValue: unknown;
  let hasParam = false;

  for (const chunk of chunks) {
    if (chunk && typeof chunk === 'object') {
      if (
        'name' in chunk &&
        typeof (chunk as { name: unknown }).name === 'string'
      ) {
        columnName = (chunk as { name: string }).name;
      } else if ('value' in chunk && 'encoder' in chunk) {
        paramValue = (chunk as { value: unknown }).value;
        hasParam = true;
      }
    }
  }

  if (columnName && hasParam) {
    return [...nested, { column: columnName, value: paramValue }];
  }

  return nested;
}

interface FakeDocumentRow {
  id: string;
  tenantId: string;
  filename: string;
  filePath: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  errorMessage: string | null;
}

interface FakeChunkRow {
  tenantId: string;
  documentId: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
}

function makeEmbedding(seed: number): number[] {
  return Array.from({ length: 384 }, (_, idx) => seed + idx * 0.001);
}

function createFakeDb(initialDocs: FakeDocumentRow[], initialChunks: FakeChunkRow[] = []) {
  const docRows: FakeDocumentRow[] = initialDocs.map((d) => ({ ...d }));
  const chunkRows: FakeChunkRow[] = initialChunks.map((c) => ({ ...c }));
  const whereLog: Array<{ op: string; table: unknown; conditions: SqlCondition[] }> = [];
  const txOperations: string[] = [];
  let transactionCount = 0;

  function matchesDoc(row: FakeDocumentRow, conditions: SqlCondition[]) {
    return conditions.every((c) => {
      if (c.column === 'id') return row.id === c.value;
      if (c.column === 'tenant_id') return row.tenantId === c.value;
      return true;
    });
  }

  function matchesChunk(row: FakeChunkRow, conditions: SqlCondition[]) {
    return conditions.every((c) => {
      if (c.column === 'document_id') return row.documentId === c.value;
      if (c.column === 'tenant_id') return row.tenantId === c.value;
      return true;
    });
  }

  function makeExecutor(inTx: boolean) {
    return {
      update: vi.fn((table: unknown) => ({
        set: vi.fn((patch: Partial<FakeDocumentRow>) => ({
          where: vi.fn((expr: unknown) => {
            const conditions = extractSqlConditions(expr);
            whereLog.push({ op: inTx ? 'tx.update' : 'update', table, conditions });
            if (inTx) txOperations.push('update:documents');

            const matched: FakeDocumentRow[] = [];
            if (table === documents) {
              for (const row of docRows) {
                if (matchesDoc(row, conditions)) {
                  Object.assign(row, patch);
                  matched.push({ ...row });
                }
              }
            }

            const promise = Promise.resolve(matched);
            return Object.assign(promise, {
              returning: vi.fn().mockResolvedValue(matched),
            });
          }),
        })),
      })),
      delete: vi.fn((table: unknown) => ({
        where: vi.fn((expr: unknown) => {
          const conditions = extractSqlConditions(expr);
          whereLog.push({ op: inTx ? 'tx.delete' : 'delete', table, conditions });
          if (inTx) txOperations.push('delete:document_chunks');

          if (table === documentChunks) {
            for (let i = chunkRows.length - 1; i >= 0; i--) {
              if (matchesChunk(chunkRows[i], conditions)) {
                chunkRows.splice(i, 1);
              }
            }
          }
          return Promise.resolve();
        }),
      })),
      insert: vi.fn((table: unknown) => ({
        values: vi.fn((rows: FakeChunkRow | FakeChunkRow[]) => {
          if (inTx) txOperations.push('insert:document_chunks');
          if (table === documentChunks) {
            const list = Array.isArray(rows) ? rows : [rows];
            for (const row of list) {
              chunkRows.push({ ...row });
            }
          }
          return Promise.resolve();
        }),
      })),
    };
  }

  const root = makeExecutor(false);
  const transaction = vi.fn(
    async <T>(callback: (tx: ReturnType<typeof makeExecutor>) => Promise<T>) => {
      transactionCount += 1;
      const tx = makeExecutor(true);
      return callback(tx);
    },
  );

  return {
    db: { ...root, transaction } as unknown as DrizzleDb,
    docRows,
    chunkRows,
    whereLog,
    txOperations,
    getTransactionCount: () => transactionCount,
  };
}

function createService(
  db: DrizzleDb,
  options?: {
    storage?: Partial<DocumentStorageProvider>;
    textExtractor?: Partial<TextExtractorProvider>;
    embeddingProvider?: Partial<EmbeddingProvider>;
  },
) {
  const storage = {
    read: vi.fn().mockResolvedValue(Buffer.from('conteúdo de teste', 'utf-8')),
    ...options?.storage,
  } as unknown as DocumentStorageProvider;

  const textExtractor = {
    extract: vi.fn().mockResolvedValue('conteúdo de teste'),
    ...options?.textExtractor,
  } as unknown as TextExtractorProvider;

  const embeddingProvider = {
    embed: vi
      .fn()
      .mockImplementation(async (texts: string[]) =>
        texts.map((_, idx) => makeEmbedding(idx + 1)),
      ),
    ...options?.embeddingProvider,
  } as unknown as EmbeddingProvider;

  return {
    service: new IngestionService(db, storage, textExtractor, embeddingProvider),
    storage,
    textExtractor,
    embeddingProvider,
  };
}

const TENANT_ID = '11111111-1111-1111-1111-111111111111';
const OTHER_TENANT_ID = '22222222-2222-2222-2222-222222222222';
const DOC_ID = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

describe('IngestionService', () => {
  it('sets PROCESSING before extracting text', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'guide.txt',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    let statusDuringExtract: string | undefined;
    const { service } = createService(fake.db, {
      textExtractor: {
        extract: vi.fn().mockImplementation(async () => {
          statusDuringExtract = fake.docRows[0].status;
          return 'Texto do documento';
        }),
      },
    });

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });

    expect(statusDuringExtract).toBe('PROCESSING');
    expect(fake.docRows[0].status).toBe('READY');
  });

  it('inserts chunks numbered from 0 with tenantId, documentId and 384-length embeddings', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'long.txt',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    const longText = 'A'.repeat(1000) + 'B'.repeat(900);
    const { service } = createService(fake.db, {
      textExtractor: {
        extract: vi.fn().mockResolvedValue(longText),
      },
    });

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });

    expect(fake.chunkRows).toHaveLength(3);
    fake.chunkRows.forEach((row, index) => {
      expect(row.chunkIndex).toBe(index);
      expect(row.tenantId).toBe(TENANT_ID);
      expect(row.documentId).toBe(DOC_ID);
      expect(row.content.length).toBeGreaterThan(0);
      expect(row.content.length).toBeLessThanOrEqual(1000);
      expect(row.embedding).toHaveLength(384);
    });
  });

  it('replaces chunks and sets READY inside one transaction', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'doc.md',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.md`,
        status: 'PENDING',
        errorMessage: 'erro antigo',
      },
    ]);

    const { service } = createService(fake.db);

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });

    expect(fake.getTransactionCount()).toBe(1);
    expect(fake.txOperations).toEqual([
      'delete:document_chunks',
      'insert:document_chunks',
      'update:documents',
    ]);
    expect(fake.docRows[0].status).toBe('READY');
    expect(fake.docRows[0].errorMessage).toBeNull();
  });

  it('keeps only the chunks of the last run when processed twice', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'doc.txt',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    const extract = vi
      .fn()
      .mockResolvedValueOnce('primeiro texto '.repeat(120))
      .mockResolvedValueOnce('segundo texto único');

    const { service } = createService(fake.db, {
      textExtractor: { extract },
    });

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });
    expect(fake.chunkRows.length).toBeGreaterThan(1);

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });
    expect(fake.chunkRows).toHaveLength(1);
    expect(fake.chunkRows[0].chunkIndex).toBe(0);
    expect(fake.chunkRows[0].content).toBe('segundo texto único');
  });

  it('throws UnrecoverableError and inserts nothing when the file has no text', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'empty.txt',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    const { service, embeddingProvider } = createService(fake.db, {
      textExtractor: {
        extract: vi.fn().mockResolvedValue('   \n\t   '),
      },
    });

    await expect(
      service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID }),
    ).rejects.toThrow(UnrecoverableError);

    await expect(
      service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID }),
    ).rejects.toThrow('Nenhum texto encontrado no arquivo.');

    expect(fake.chunkRows).toHaveLength(0);
    expect(embeddingProvider.embed).not.toHaveBeenCalled();
    expect(fake.getTransactionCount()).toBe(0);
  });

  it('returns without writing when the document no longer exists for the tenant', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: OTHER_TENANT_ID,
        filename: 'other.txt',
        filePath: `/uploads/${OTHER_TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    const { service, storage, textExtractor, embeddingProvider } = createService(
      fake.db,
    );

    await expect(
      service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID }),
    ).resolves.toBeUndefined();

    expect(storage.read).not.toHaveBeenCalled();
    expect(textExtractor.extract).not.toHaveBeenCalled();
    expect(embeddingProvider.embed).not.toHaveBeenCalled();
    expect(fake.chunkRows).toHaveLength(0);
    expect(fake.docRows[0].status).toBe('PENDING');
  });

  it('filters every query by documentId and tenantId', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'scoped.txt',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.txt`,
        status: 'PENDING',
        errorMessage: null,
      },
    ]);

    const { service } = createService(fake.db);

    await service.ingest({ documentId: DOC_ID, tenantId: TENANT_ID });
    await service.markFailed(
      { documentId: DOC_ID, tenantId: TENANT_ID },
      'Falha ao processar o arquivo.',
    );

    expect(fake.whereLog).toHaveLength(4);
    for (const entry of fake.whereLog) {
      const tenantCond = entry.conditions.find((c) => c.column === 'tenant_id');
      expect(tenantCond?.value).toBe(TENANT_ID);

      if (entry.table === documents) {
        const idCond = entry.conditions.find((c) => c.column === 'id');
        expect(idCond?.value).toBe(DOC_ID);
      } else if (entry.table === documentChunks) {
        const docIdCond = entry.conditions.find(
          (c) => c.column === 'document_id',
        );
        expect(docIdCond?.value).toBe(DOC_ID);
      }
    }
  });

  it('marks the document FAILED with errorMessage filtered by id and tenantId', async () => {
    const fake = createFakeDb([
      {
        id: DOC_ID,
        tenantId: TENANT_ID,
        filename: 'broken.pdf',
        filePath: `/uploads/${TENANT_ID}/${DOC_ID}.pdf`,
        status: 'PROCESSING',
        errorMessage: null,
      },
      {
        id: DOC_ID,
        tenantId: OTHER_TENANT_ID,
        filename: 'other.pdf',
        filePath: `/uploads/${OTHER_TENANT_ID}/${DOC_ID}.pdf`,
        status: 'PROCESSING',
        errorMessage: null,
      },
    ]);

    const { service } = createService(fake.db);

    await service.markFailed(
      { documentId: DOC_ID, tenantId: TENANT_ID },
      'Falha ao processar o arquivo.',
    );

    expect(fake.docRows[0].status).toBe('FAILED');
    expect(fake.docRows[0].errorMessage).toBe('Falha ao processar o arquivo.');
    expect(fake.docRows[1].status).toBe('PROCESSING');
    expect(fake.docRows[1].errorMessage).toBeNull();
  });
});
