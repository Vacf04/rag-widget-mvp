import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import type { Queue } from 'bullmq';
import type { DrizzleDb } from '../../infra/database/database.module.js';
import {
  RAG_INGESTION_JOB_NAME,
  RAG_INGESTION_JOB_OPTIONS,
} from '../../infra/queues/queues.constants.js';
import type { IngestionJobData } from '../rag/interfaces/ingestion-job.interface.js';
import { DocumentsService } from './documents.service.js';
import type {
  DocumentView,
  UploadedDocumentFile,
} from './interfaces/document.interface.js';
import type { DocumentStorageProvider } from './providers/document-storage.provider.js';

function makeFile(
  originalname: string,
  content = 'hello world',
): UploadedDocumentFile {
  const buffer = Buffer.from(content, 'utf-8');
  return { originalname, buffer, size: buffer.length };
}

function createDbMock(overrides: {
  selectResult?: unknown[];
  listResult?: unknown[];
  insertResult?: unknown[];
  insertError?: unknown;
  updateResult?: unknown[];
  deleteResult?: unknown[];
}) {
  const selectWhere = vi.fn().mockImplementation(() => ({
    orderBy: vi.fn().mockResolvedValue(overrides.listResult ?? []),
    limit: vi.fn().mockResolvedValue(overrides.selectResult ?? []),
  }));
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

  const updateWhere = vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(overrides.updateResult ?? []),
  });
  const updateSet = vi.fn().mockReturnValue({ where: updateWhere });
  const update = vi.fn().mockReturnValue({ set: updateSet });

  const deleteWhere = vi.fn().mockReturnValue({
    returning: vi.fn().mockResolvedValue(overrides.deleteResult ?? []),
  });
  const del = vi.fn().mockReturnValue({ where: deleteWhere });

  return {
    db: { select, insert, update, delete: del } as unknown as DrizzleDb,
    select,
    selectWhere,
    insert,
    insertValues,
    update,
    updateSet,
    updateWhere,
    del,
    deleteWhere,
  };
}

function createService(
  db: DrizzleDb,
  options?: {
    storage?: Partial<DocumentStorageProvider>;
    queue?: Partial<Queue<IngestionJobData>>;
  },
) {
  const storage = {
    save: vi
      .fn()
      .mockImplementation(
        async (tenantId: string, documentId: string, ext: string) =>
          `/uploads/${tenantId}/${documentId}${ext}`,
      ),
    read: vi.fn().mockResolvedValue(Buffer.from('')),
    remove: vi.fn().mockResolvedValue(undefined),
    ...options?.storage,
  } as unknown as DocumentStorageProvider;

  const queue = {
    add: vi.fn().mockResolvedValue({ id: 'job-1' }),
    ...options?.queue,
  } as unknown as Queue<IngestionJobData>;

  return {
    service: new DocumentsService(db, queue, storage),
    storage,
    queue,
  };
}

describe('DocumentsService', () => {
  it('saves valid files, inserts PENDING rows and returns DocumentView without filePath or tenantId', async () => {
    const createdAt = new Date('2026-12-04T12:00:00.000Z');
    const returnedDocs: DocumentView[] = [
      {
        id: 'doc-1',
        filename: 'guide.txt',
        status: 'PENDING',
        errorMessage: null,
        createdAt,
      },
      {
        id: 'doc-2',
        filename: 'notes.md',
        status: 'PENDING',
        errorMessage: null,
        createdAt,
      },
    ];
    const { db, insertValues } = createDbMock({ insertResult: returnedDocs });
    const { service, storage, queue } = createService(db);

    const result = await service.upload('tenant-1', [
      makeFile('guide.txt', 'Guide text'),
      makeFile('notes.md', '# Notes'),
    ]);

    expect(storage.save).toHaveBeenCalledTimes(2);
    expect(storage.save).toHaveBeenNthCalledWith(
      1,
      'tenant-1',
      expect.any(String),
      '.txt',
      expect.any(Buffer),
    );
    expect(storage.save).toHaveBeenNthCalledWith(
      2,
      'tenant-1',
      expect.any(String),
      '.md',
      expect.any(Buffer),
    );

    const insertedRows = insertValues.mock.calls[0]?.[0] as Array<{
      id: string;
      tenantId: string;
      filename: string;
      filePath: string;
      status: string;
    }>;
    expect(insertedRows).toHaveLength(2);
    expect(insertedRows[0]).toMatchObject({
      tenantId: 'tenant-1',
      filename: 'guide.txt',
      status: 'PENDING',
    });
    expect(insertedRows[1]).toMatchObject({
      tenantId: 'tenant-1',
      filename: 'notes.md',
      status: 'PENDING',
    });

    expect(queue.add).toHaveBeenCalledTimes(2);
    expect(result).toEqual(returnedDocs);
    for (const doc of result) {
      expect('filePath' in doc).toBe(false);
      expect('tenantId' in doc).toBe(false);
    }
  });

  it('enqueues each job with attempts 3 and exponential backoff', async () => {
    const createdAt = new Date('2026-12-04T12:00:00.000Z');
    const returnedDocs: DocumentView[] = [
      {
        id: 'doc-a',
        filename: 'a.txt',
        status: 'PENDING',
        errorMessage: null,
        createdAt,
      },
      {
        id: 'doc-b',
        filename: 'b.pdf',
        status: 'PENDING',
        errorMessage: null,
        createdAt,
      },
    ];
    const { db } = createDbMock({ insertResult: returnedDocs });
    const { service, queue } = createService(db);

    await service.upload('tenant-1', [
      makeFile('a.txt', 'alpha'),
      makeFile('b.pdf', '%PDF-1.4\nbody'),
    ]);

    expect(queue.add).toHaveBeenCalledTimes(2);
    expect(queue.add).toHaveBeenNthCalledWith(
      1,
      RAG_INGESTION_JOB_NAME,
      { documentId: 'doc-a', tenantId: 'tenant-1' },
      expect.objectContaining({
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
      }),
    );
    expect(queue.add).toHaveBeenNthCalledWith(
      2,
      RAG_INGESTION_JOB_NAME,
      { documentId: 'doc-b', tenantId: 'tenant-1' },
      RAG_INGESTION_JOB_OPTIONS,
    );
  });

  it('saves and enqueues nothing when file validation fails', async () => {
    const { db, insert } = createDbMock({});
    const { service, storage, queue } = createService(db);

    await expect(
      service.upload('tenant-1', [makeFile('bad.docx', 'binary')]),
    ).rejects.toThrow(
      new BadRequestException(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      ),
    );

    expect(storage.save).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('removes saved files when the database insert fails', async () => {
    const { db } = createDbMock({
      insertError: new Error('db connection lost'),
    });
    const { service, storage, queue } = createService(db);

    await expect(
      service.upload('tenant-1', [
        makeFile('one.txt', '1'),
        makeFile('two.md', '2'),
      ]),
    ).rejects.toThrow('db connection lost');

    expect(storage.save).toHaveBeenCalledTimes(2);
    expect(storage.remove).toHaveBeenCalledTimes(2);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('lists only the tenant documents ordered by createdAt desc', async () => {
    const docs: DocumentView[] = [
      {
        id: 'doc-new',
        filename: 'new.txt',
        status: 'READY',
        errorMessage: null,
        createdAt: new Date('2026-12-04T15:00:00.000Z'),
      },
      {
        id: 'doc-old',
        filename: 'old.txt',
        status: 'PENDING',
        errorMessage: null,
        createdAt: new Date('2026-12-04T10:00:00.000Z'),
      },
    ];
    const { db, select, selectWhere } = createDbMock({ listResult: docs });
    const { service } = createService(db);

    const result = await service.list('tenant-1');

    expect(select).toHaveBeenCalledTimes(1);
    expect(selectWhere).toHaveBeenCalledTimes(1);
    expect(result).toEqual(docs);
  });

  it('removes the document row and deletes its file from disk', async () => {
    const { db, deleteWhere } = createDbMock({
      deleteResult: [
        { id: 'doc-1', filePath: '/uploads/tenant-1/doc-1.txt' },
      ],
    });
    const { service, storage } = createService(db);

    await service.remove('tenant-1', 'doc-1');

    expect(deleteWhere).toHaveBeenCalledTimes(1);
    expect(storage.remove).toHaveBeenCalledWith(
      '/uploads/tenant-1/doc-1.txt',
    );
  });

  it('throws 404 Documento não encontrado. when deleting a missing or other-tenant document', async () => {
    const { db } = createDbMock({ deleteResult: [] });
    const { service, storage } = createService(db);

    await expect(service.remove('tenant-1', 'doc-other')).rejects.toThrow(
      new NotFoundException('Documento não encontrado.'),
    );
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('deletes the row even when the file is already missing', async () => {
    const { db } = createDbMock({
      deleteResult: [
        { id: 'doc-missing', filePath: '/uploads/tenant-1/doc-missing.txt' },
      ],
    });
    const { service, storage } = createService(db, {
      storage: { remove: vi.fn().mockResolvedValue(undefined) },
    });

    await expect(
      service.remove('tenant-1', 'doc-missing'),
    ).resolves.toBeUndefined();
    expect(storage.remove).toHaveBeenCalledWith(
      '/uploads/tenant-1/doc-missing.txt',
    );
  });

  it('reprocesses a FAILED document by resetting to PENDING, clearing errorMessage and enqueueing a job', async () => {
    const updatedDoc: DocumentView = {
      id: 'doc-failed',
      filename: 'broken.pdf',
      status: 'PENDING',
      errorMessage: null,
      createdAt: new Date('2026-12-04T10:00:00.000Z'),
    };
    const { db, updateSet } = createDbMock({
      selectResult: [{ id: 'doc-failed', status: 'FAILED' }],
      updateResult: [updatedDoc],
    });
    const { service, queue } = createService(db);

    const result = await service.reprocess('tenant-1', 'doc-failed');

    expect(updateSet).toHaveBeenCalledWith({
      status: 'PENDING',
      errorMessage: null,
    });
    expect(queue.add).toHaveBeenCalledWith(
      RAG_INGESTION_JOB_NAME,
      { documentId: 'doc-failed', tenantId: 'tenant-1' },
      RAG_INGESTION_JOB_OPTIONS,
    );
    expect(result).toEqual(updatedDoc);
  });

  it('throws 404 Documento não encontrado. when reprocessing a missing or other-tenant document', async () => {
    const { db } = createDbMock({ selectResult: [] });
    const { service, queue } = createService(db);

    await expect(service.reprocess('tenant-1', 'doc-404')).rejects.toThrow(
      new NotFoundException('Documento não encontrado.'),
    );
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('throws 409 when reprocessing a READY document and enqueues nothing', async () => {
    const { db, update } = createDbMock({
      selectResult: [{ id: 'doc-ready', status: 'READY' }],
    });
    const { service, queue } = createService(db);

    await expect(service.reprocess('tenant-1', 'doc-ready')).rejects.toThrow(
      new ConflictException(
        'Somente documentos com falha podem ser reprocessados.',
      ),
    );
    expect(update).not.toHaveBeenCalled();
    expect(queue.add).not.toHaveBeenCalled();
  });

  it('throws 409 when reprocessing a PENDING or PROCESSING document and enqueues nothing', async () => {
    const { db: dbPending } = createDbMock({
      selectResult: [{ id: 'doc-p', status: 'PENDING' }],
    });
    const { service: servicePending, queue: queuePending } =
      createService(dbPending);

    await expect(
      servicePending.reprocess('tenant-1', 'doc-p'),
    ).rejects.toThrow(
      new ConflictException(
        'Somente documentos com falha podem ser reprocessados.',
      ),
    );
    expect(queuePending.add).not.toHaveBeenCalled();

    const { db: dbProc } = createDbMock({
      selectResult: [{ id: 'doc-proc', status: 'PROCESSING' }],
    });
    const { service: serviceProc, queue: queueProc } = createService(dbProc);

    await expect(
      serviceProc.reprocess('tenant-1', 'doc-proc'),
    ).rejects.toThrow(
      new ConflictException(
        'Somente documentos com falha podem ser reprocessados.',
      ),
    );
    expect(queueProc.add).not.toHaveBeenCalled();
  });
});
