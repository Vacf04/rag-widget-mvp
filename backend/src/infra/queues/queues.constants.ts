import type { JobsOptions } from 'bullmq';

export const RAG_INGESTION_QUEUE = 'rag-ingestion';
export const NOTIFICATIONS_QUEUE = 'notifications';

export const RAG_INGESTION_JOB_NAME = 'ingest-document';

export const RAG_INGESTION_JOB_OPTIONS: JobsOptions = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5000 },
  removeOnComplete: true,
  removeOnFail: 100,
};
