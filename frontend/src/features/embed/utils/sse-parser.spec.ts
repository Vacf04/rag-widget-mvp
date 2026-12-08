import { describe, expect, it } from 'vitest';
import type { EmbedSseEvent } from '@/features/embed/types';
import { parseSseStream } from '@/features/embed/utils/sse-parser';

function createByteStream(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('parseSseStream', () => {
  it('parses delta and done events emitted across multiple chunks in order', async () => {
    const stream = createByteStream([
      'event: delta\ndata: {"type":"delta","text":"Olá "}\n\n',
      'event: delta\ndata: {"type":"delta","text":"mundo!"}\n\n',
      'event: done\ndata: {"type":"done","conversationId":"conv-1","messageId":"msg-1","content":"Olá mundo!"}\n\n',
    ]);

    const received: EmbedSseEvent[] = [];
    await parseSseStream(stream, (event) => received.push(event));

    expect(received).toEqual([
      { type: 'delta', text: 'Olá ' },
      { type: 'delta', text: 'mundo!' },
      {
        type: 'done',
        conversationId: 'conv-1',
        messageId: 'msg-1',
        content: 'Olá mundo!',
      },
    ]);
  });

  it('handles events split across arbitrary byte boundaries', async () => {
    const fullPayload =
      'event: delta\ndata: {"type":"delta","text":"Resposta com acentuação: çãõ"}\n\n' +
      'event: done\ndata: {"type":"done","conversationId":"c1","messageId":"m1","content":"Resposta com acentuação: çãõ"}\n\n';
    const bytes = new TextEncoder().encode(fullPayload);

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7) {
          controller.enqueue(bytes.slice(i, i + 7));
        }
        controller.close();
      },
    });

    const received: EmbedSseEvent[] = [];
    await parseSseStream(stream, (event) => received.push(event));

    expect(received).toEqual([
      { type: 'delta', text: 'Resposta com acentuação: çãõ' },
      {
        type: 'done',
        conversationId: 'c1',
        messageId: 'm1',
        content: 'Resposta com acentuação: çãõ',
      },
    ]);
  });

  it('parses multiple events packed into a single chunk and supports CRLF delimiters', async () => {
    const stream = createByteStream([
      'event: delta\r\ndata: {"type":"delta","text":"Parte 1"}\r\n\r\n' +
        'event: error\r\ndata: {"type":"error","message":"Falha no provedor"}\r\n\r\n',
    ]);

    const received: EmbedSseEvent[] = [];
    await parseSseStream(stream, (event) => received.push(event));

    expect(received).toEqual([
      { type: 'delta', text: 'Parte 1' },
      { type: 'error', message: 'Falha no provedor' },
    ]);
  });

  it('ignores comment frames and malformed JSON frames without throwing', async () => {
    const stream = createByteStream([
      ': keep-alive\n\n',
      'event: delta\ndata: {not-valid-json\n\n',
      'event: delta\ndata: {"type":"unknown","foo":"bar"}\n\n',
      'event: error\ndata: {"type":"error","message":"Erro recuperável"}\n\n',
    ]);

    const received: EmbedSseEvent[] = [];
    await parseSseStream(stream, (event) => received.push(event));

    expect(received).toEqual([
      { type: 'error', message: 'Erro recuperável' },
    ]);
  });
});
