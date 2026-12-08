import { createGroq, type GroqProvider } from '@ai-sdk/groq';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { streamText } from 'ai';
import type { EnvConfig } from '../../common/config/env.config.js';
import type { StreamChatInput } from './interfaces/llm.interface.js';

export const DEFAULT_MAX_OUTPUT_TOKENS = 600;

@Injectable()
export class LlmProvider {
  private readonly groq: GroqProvider;
  private readonly modelName: string;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.groq = createGroq({
      apiKey: this.configService.get('GROQ_API_KEY', { infer: true }),
    });
    this.modelName = this.configService.get('GROQ_MODEL', { infer: true });
  }

  streamChat(input: StreamChatInput): AsyncIterable<string> {
    const result = streamText({
      model: this.groq(this.modelName),
      system: input.systemPrompt,
      messages: [
        ...input.history,
        { role: 'user', content: input.userMessage },
      ],
      maxOutputTokens: DEFAULT_MAX_OUTPUT_TOKENS,
      providerOptions: {
        groq: {
          reasoningEffort: 'low',
          reasoningFormat: 'hidden',
        },
      },
      abortSignal: input.abortSignal,
    });

    return result.textStream;
  }
}
