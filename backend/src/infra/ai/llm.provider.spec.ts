import type { ConfigService } from '@nestjs/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EnvConfig } from '../../common/config/env.config.js';

const { createGroqMock, groqModelFactoryMock, streamTextMock } = vi.hoisted(() => {
  const modelFactory = vi.fn((modelName: string) => ({ provider: 'groq', modelName }));
  return {
    groqModelFactoryMock: modelFactory,
    createGroqMock: vi.fn(() => modelFactory),
    streamTextMock: vi.fn(),
  };
});

vi.mock('@ai-sdk/groq', () => ({
  createGroq: createGroqMock,
}));

vi.mock('ai', () => ({
  streamText: streamTextMock,
}));

import { LlmProvider } from './llm.provider.js';

function createConfigService(overrides?: Partial<Pick<EnvConfig, 'GROQ_API_KEY' | 'GROQ_MODEL'>>) {
  const values: Record<string, string> = {
    GROQ_API_KEY: overrides?.GROQ_API_KEY ?? 'gsk_test_secret_key',
    GROQ_MODEL: overrides?.GROQ_MODEL ?? 'llama-3.1-8b-instant',
  };

  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService<EnvConfig, true>;
}

async function* makeAsyncChunks(chunks: string[]): AsyncIterable<string> {
  for (const chunk of chunks) {
    yield chunk;
  }
}

describe('LlmProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('initializes Groq client with GROQ_API_KEY and GROQ_MODEL from ConfigService', () => {
    const configService = createConfigService({
      GROQ_API_KEY: 'gsk_custom_key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
    });

    streamTextMock.mockReturnValue({ textStream: makeAsyncChunks([]) });

    const provider = new LlmProvider(configService);
    provider.streamChat({
      systemPrompt: 'Responda usando apenas o contexto.',
      history: [],
      userMessage: 'Olá',
    });

    expect(createGroqMock).toHaveBeenCalledWith({ apiKey: 'gsk_custom_key' });
    expect(groqModelFactoryMock).toHaveBeenCalledWith('llama-3.3-70b-versatile');
  });

  it('passes system prompt, conversation history, and user message to streamText and yields chunks', async () => {
    const configService = createConfigService();
    streamTextMock.mockReturnValue({
      textStream: makeAsyncChunks(['Olá, ', 'atendemos ', 'das 9h às 18h.']),
    });

    const provider = new LlmProvider(configService);
    const stream = provider.streamChat({
      systemPrompt: 'Contexto: atendemos das 9h às 18h.',
      history: [
        { role: 'user', content: 'Oi' },
        { role: 'assistant', content: 'Olá! Como posso ajudar?' },
      ],
      userMessage: 'Qual o horário?',
    });

    const received: string[] = [];
    for await (const chunk of stream) {
      received.push(chunk);
    }

    expect(received).toEqual(['Olá, ', 'atendemos ', 'das 9h às 18h.']);
    expect(streamTextMock).toHaveBeenCalledWith({
      model: { provider: 'groq', modelName: 'llama-3.1-8b-instant' },
      system: 'Contexto: atendemos das 9h às 18h.',
      messages: [
        { role: 'user', content: 'Oi' },
        { role: 'assistant', content: 'Olá! Como posso ajudar?' },
        { role: 'user', content: 'Qual o horário?' },
      ],
      maxOutputTokens: 600,
      providerOptions: {
        groq: {
          reasoningEffort: 'low',
          reasoningFormat: 'hidden',
        },
      },
      abortSignal: undefined,
    });
  });

  it('forwards abortSignal to streamText', () => {
    const configService = createConfigService();
    const controller = new AbortController();
    streamTextMock.mockReturnValue({ textStream: makeAsyncChunks([]) });

    const provider = new LlmProvider(configService);
    provider.streamChat({
      systemPrompt: 'System',
      history: [],
      userMessage: 'Pergunta',
      abortSignal: controller.signal,
    });

    expect(streamTextMock).toHaveBeenCalledWith(
      expect.objectContaining({
        abortSignal: controller.signal,
      }),
    );
  });
});
