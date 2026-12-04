import {
  type FeatureExtractionPipeline,
  pipeline,
} from '@huggingface/transformers';
import { Injectable, Logger } from '@nestjs/common';

export const EMBEDDING_MODEL = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const EMBEDDING_BATCH_SIZE = 16;

@Injectable()
export class EmbeddingProvider {
  private readonly logger = new Logger(EmbeddingProvider.name);
  private extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

  private getExtractor(): Promise<FeatureExtractionPipeline> {
    if (!this.extractorPromise) {
      this.logger.log(`Loading embedding model ${EMBEDDING_MODEL}`);
      this.extractorPromise = (
        pipeline('feature-extraction', EMBEDDING_MODEL) as unknown as Promise<FeatureExtractionPipeline>
      ).catch((error) => {
        this.extractorPromise = null;
        throw error;
      });
    }
    return this.extractorPromise;
  }

  async embed(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) {
      return [];
    }

    const extractor = await this.getExtractor();
    const embeddings: number[][] = [];

    for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
      const tensor = await extractor(batch, {
        pooling: 'mean',
        normalize: true,
      });
      const vectors = tensor.tolist() as number[][];
      embeddings.push(...vectors);
    }

    return embeddings;
  }
}
