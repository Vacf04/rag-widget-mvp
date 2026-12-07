import type { FeatureExtractionPipeline } from '@huggingface/transformers';

const { pipelineMock, envMock } = vi.hoisted(() => ({
  pipelineMock: vi.fn(),
  envMock: { cacheDir: '' },
}));

vi.mock('@huggingface/transformers', () => ({
  pipeline: pipelineMock,
  env: envMock,
}));

import {
  EMBEDDING_BATCH_SIZE,
  EMBEDDING_CACHE_DIR,
  EMBEDDING_MODEL,
  EmbeddingProvider,
} from './embedding.provider.js';

function makeVector(seed: number): number[] {
  return Array.from({ length: 384 }, (_, idx) => seed + idx * 0.001);
}

describe('EmbeddingProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates the pipeline once and reuses it', async () => {
    const extractor = vi.fn().mockImplementation(async (batch: string[]) => ({
      tolist: () => batch.map((_, idx) => makeVector(idx + 1)),
    }));
    pipelineMock.mockResolvedValue(
      extractor as unknown as FeatureExtractionPipeline,
    );

    const provider = new EmbeddingProvider();

    const first = await provider.embed(['chunk 1']);
    const second = await provider.embed(['chunk 2', 'chunk 3']);
    const [concurrentA, concurrentB] = await Promise.all([
      provider.embed(['chunk 4']),
      provider.embed(['chunk 5']),
    ]);

    expect(envMock.cacheDir).toBe(EMBEDDING_CACHE_DIR);
    expect(pipelineMock).toHaveBeenCalledTimes(1);
    expect(pipelineMock).toHaveBeenCalledWith(
      'feature-extraction',
      EMBEDDING_MODEL,
      { dtype: 'q8' },
    );
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(2);
    expect(concurrentA).toHaveLength(1);
    expect(concurrentB).toHaveLength(1);
  });

  it('returns one 384-number array per input in order across batches of 16', async () => {
    const batchesSeen: string[][] = [];
    const extractor = vi
      .fn()
      .mockImplementation(
        async (batch: string[], options: Record<string, unknown>) => {
          expect(options).toEqual({ pooling: 'mean', normalize: true });
          batchesSeen.push(batch);
          return {
            tolist: () =>
              batch.map((item) => {
                const index = Number(item.replace('chunk-', ''));
                return makeVector(index);
              }),
          };
        },
      );
    pipelineMock.mockResolvedValue(
      extractor as unknown as FeatureExtractionPipeline,
    );

    const provider = new EmbeddingProvider();
    const inputs = Array.from({ length: 35 }, (_, i) => `chunk-${i}`);

    const vectors = await provider.embed(inputs);

    expect(batchesSeen).toHaveLength(3);
    expect(batchesSeen[0]).toHaveLength(EMBEDDING_BATCH_SIZE);
    expect(batchesSeen[1]).toHaveLength(EMBEDDING_BATCH_SIZE);
    expect(batchesSeen[2]).toHaveLength(3);
    expect(vectors).toHaveLength(35);
    vectors.forEach((vec, i) => {
      expect(vec).toHaveLength(384);
      expect(vec[0]).toBe(i);
    });
  });

  it('returns an empty array without loading the pipeline for empty input', async () => {
    const provider = new EmbeddingProvider();

    const vectors = await provider.embed([]);

    expect(vectors).toEqual([]);
    expect(pipelineMock).not.toHaveBeenCalled();
  });
});
