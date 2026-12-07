import { type Job, UnrecoverableError } from 'bullmq';
import type { IngestionService } from './ingestion.service.js';
import type { IngestionJobData } from './interfaces/ingestion-job.interface.js';
import { RagIngestionProcessor } from './rag-ingestion.processor.js';

function makeJob(overrides?: {
  attemptsMade?: number;
  attempts?: number;
  data?: IngestionJobData;
}): Job<IngestionJobData> {
  return {
    id: 'job-1',
    data: overrides?.data ?? {
      documentId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      tenantId: '11111111-1111-1111-1111-111111111111',
    },
    attemptsMade: overrides?.attemptsMade ?? 0,
    opts: {
      attempts: overrides?.attempts ?? 3,
    },
  } as unknown as Job<IngestionJobData>;
}

describe('RagIngestionProcessor', () => {
  it('completes without calling markFailed when ingestion succeeds', async () => {
    const ingestionService = {
      ingest: vi.fn().mockResolvedValue(undefined),
      markFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as IngestionService;

    const processor = new RagIngestionProcessor(ingestionService);
    const job = makeJob();

    await expect(processor.process(job)).resolves.toBeUndefined();

    expect(ingestionService.ingest).toHaveBeenCalledWith(job.data);
    expect(ingestionService.markFailed).not.toHaveBeenCalled();
  });

  it('rethrows without marking FAILED before the last attempt', async () => {
    const transientError = new Error('transient read error');
    const ingestionService = {
      ingest: vi.fn().mockRejectedValue(transientError),
      markFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as IngestionService;

    const processor = new RagIngestionProcessor(ingestionService);

    const attempt1 = makeJob({ attemptsMade: 0, attempts: 3 });
    await expect(processor.process(attempt1)).rejects.toThrow(transientError);

    const attempt2 = makeJob({ attemptsMade: 1, attempts: 3 });
    await expect(processor.process(attempt2)).rejects.toThrow(transientError);

    expect(ingestionService.markFailed).not.toHaveBeenCalled();
  });

  it('marks FAILED with Falha ao processar o arquivo. on the last attempt', async () => {
    const fatalError = new Error('disk failure');
    const ingestionService = {
      ingest: vi.fn().mockRejectedValue(fatalError),
      markFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as IngestionService;

    const processor = new RagIngestionProcessor(ingestionService);
    const attempt3 = makeJob({ attemptsMade: 2, attempts: 3 });

    await expect(processor.process(attempt3)).rejects.toThrow(fatalError);

    expect(ingestionService.markFailed).toHaveBeenCalledTimes(1);
    expect(ingestionService.markFailed).toHaveBeenCalledWith(
      attempt3.data,
      'Falha ao processar o arquivo.',
    );
  });

  it('marks FAILED with the message of an UnrecoverableError', async () => {
    const unrecoverable = new UnrecoverableError(
      'Nenhum texto encontrado no arquivo.',
    );
    const ingestionService = {
      ingest: vi.fn().mockRejectedValue(unrecoverable),
      markFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as IngestionService;

    const processor = new RagIngestionProcessor(ingestionService);
    const attempt1 = makeJob({ attemptsMade: 0, attempts: 3 });

    await expect(processor.process(attempt1)).rejects.toThrow(unrecoverable);

    expect(ingestionService.markFailed).toHaveBeenCalledTimes(1);
    expect(ingestionService.markFailed).toHaveBeenCalledWith(
      attempt1.data,
      'Nenhum texto encontrado no arquivo.',
    );
  });

  it('marks FAILED on worker failed event when BullMQ fails a stalled job', async () => {
    const ingestionService = {
      ingest: vi.fn(),
      markFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as IngestionService;

    const processor = new RagIngestionProcessor(ingestionService);
    const job = makeJob({ attemptsMade: 1, attempts: 3 });

    await processor.onFailed(
      job,
      new UnrecoverableError('job stalled more than allowable limit'),
    );

    expect(ingestionService.markFailed).toHaveBeenCalledTimes(1);
    expect(ingestionService.markFailed).toHaveBeenCalledWith(
      job.data,
      'Falha ao processar o arquivo.',
    );
  });
});
