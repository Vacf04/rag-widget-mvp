import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { type Job, UnrecoverableError } from 'bullmq';
import { RAG_INGESTION_QUEUE } from '../../infra/queues/queues.constants.js';
import { IngestionService } from './ingestion.service.js';
import type { IngestionJobData } from './interfaces/ingestion-job.interface.js';

const GENERIC_FAILURE_MESSAGE = 'Falha ao processar o arquivo.';
const INGESTION_LOCK_DURATION_MS = 120_000;

@Processor(RAG_INGESTION_QUEUE, {
  concurrency: 1,
  lockDuration: INGESTION_LOCK_DURATION_MS,
})
export class RagIngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(RagIngestionProcessor.name);

  constructor(private readonly ingestionService: IngestionService) {
    super();
  }

  async process(job: Job<IngestionJobData>): Promise<void> {
    try {
      await this.ingestionService.ingest(job.data);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const maxAttempts = job.opts.attempts ?? 1;
      const attempt = job.attemptsMade + 1;

      if (error instanceof UnrecoverableError) {
        this.logger.error(
          `Unrecoverable ingestion failure document=${job.data.documentId} tenant=${job.data.tenantId}: ${reason}`,
        );
        await this.ingestionService.markFailed(job.data, error.message);
      } else if (attempt >= maxAttempts) {
        this.logger.error(
          `Ingestion failed on final attempt ${attempt}/${maxAttempts} document=${job.data.documentId} tenant=${job.data.tenantId}: ${reason}`,
        );
        await this.ingestionService.markFailed(
          job.data,
          GENERIC_FAILURE_MESSAGE,
        );
      } else {
        this.logger.warn(
          `Ingestion attempt ${attempt}/${maxAttempts} failed document=${job.data.documentId} tenant=${job.data.tenantId}: ${reason}`,
        );
      }

      throw error;
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(
    job: Job<IngestionJobData> | undefined,
    error: Error,
  ): Promise<void> {
    if (!job || !error.message.includes('stalled')) {
      return;
    }

    this.logger.error(
      `Ingestion stalled permanently document=${job.data.documentId} tenant=${job.data.tenantId}: ${error.message}`,
    );
    await this.ingestionService.markFailed(job.data, GENERIC_FAILURE_MESSAGE);
  }
}
