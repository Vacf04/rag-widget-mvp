import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmbedSseEvent } from '@/features/embed/types';
import {
  getEmbedMessages,
  streamEmbedMessage,
} from '@/features/embed/services/embed-chat-client';

function createSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream; charset=utf-8' },
  });
}

describe('embedChatClient', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('getEmbedMessages', () => {
    it('fetches visitor history with encoded publicKey and visitorId query param', async () => {
      const historyPayload = {
        success: true,
        status: 200,
        message: 'Histórico recuperado.',
        error: null,
        data: {
          conversationId: 'conv-1',
          tenantName: 'Acme Corp',
          messages: [
            {
              id: 'm1',
              role: 'user',
              content: 'Oi',
              createdAt: '2026-12-08T10:00:00.000Z',
            },
          ],
        },
        meta: null,
      };
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(historyPayload), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const result = await getEmbedMessages('pk_live_1', 'vis 123');

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3001/chat/widget/pk_live_1/messages?visitorId=vis+123',
        expect.objectContaining({
          method: 'GET',
          cache: 'no-store',
        }),
      );
      expect(result).toEqual(historyPayload);
    });

    it('returns 403 ApiResponse when Origin is rejected', async () => {
      const forbiddenPayload = {
        success: false,
        status: 403,
        message: 'Origem não autorizada.',
        error: 'Forbidden',
        data: null,
        meta: null,
      };
      fetchMock.mockResolvedValueOnce(
        new Response(JSON.stringify(forbiddenPayload), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

      const result = await getEmbedMessages('pk_live_1', 'vis-1');

      expect(result.success).toBe(false);
      expect(result.status).toBe(403);
      expect(result.message).toBe('Origem não autorizada.');
    });

    it('returns network error ApiResponse when fetch throws', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

      const result = await getEmbedMessages('pk_live_1', 'vis-1');

      expect(result.success).toBe(false);
      expect(result.status).toBe(500);
      expect(result.data).toBeNull();
    });
  });

  describe('streamEmbedMessage', () => {
    it('sends POST JSON payload and forwards parsed SSE events in order', async () => {
      fetchMock.mockResolvedValueOnce(
        createSseResponse([
          'event: delta\ndata: {"type":"delta","text":"Olá "}\n\n',
          'event: delta\ndata: {"type":"delta","text":"visitante!"}\n\n',
          'event: done\ndata: {"type":"done","conversationId":"c1","messageId":"m2","content":"Olá visitante!"}\n\n',
        ]),
      );

      const controller = new AbortController();
      const events: EmbedSseEvent[] = [];

      const result = await streamEmbedMessage(
        'pk_live_1',
        { visitorId: 'vis-1', message: 'Bom dia' },
        (event) => events.push(event),
        controller.signal,
      );

      expect(fetchMock).toHaveBeenCalledWith(
        'http://localhost:3001/chat/widget/pk_live_1/messages',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'text/event-stream',
          },
          body: JSON.stringify({ visitorId: 'vis-1', message: 'Bom dia' }),
          signal: controller.signal,
        },
      );
      expect(result).toEqual({ ok: true });
      expect(events).toEqual([
        { type: 'delta', text: 'Olá ' },
        { type: 'delta', text: 'visitante!' },
        {
          type: 'done',
          conversationId: 'c1',
          messageId: 'm2',
          content: 'Olá visitante!',
        },
      ]);
    });

    it('returns structured 403 error without parsing stream when Origin is rejected', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            status: 403,
            message: 'Origin não autorizada.',
          }),
          {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      const onEvent = vi.fn();
      const result = await streamEmbedMessage(
        'pk_live_1',
        { visitorId: 'vis-1', message: 'Oi' },
        onEvent,
      );

      expect(onEvent).not.toHaveBeenCalled();
      expect(result).toEqual({
        ok: false,
        status: 403,
        message: 'Origin não autorizada.',
      });
    });

    it('returns structured 404 or 502 error when backend rejects pre-stream', async () => {
      fetchMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            status: 404,
            message: 'Widget não encontrado.',
          }),
          {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

      const result = await streamEmbedMessage(
        'pk_missing',
        { visitorId: 'vis-1', message: 'Oi' },
        vi.fn(),
      );

      expect(result).toEqual({
        ok: false,
        status: 404,
        message: 'Widget não encontrado.',
      });
    });

    it('returns error result when network fails during streaming', async () => {
      fetchMock.mockRejectedValueOnce(new TypeError('Network failure'));

      const result = await streamEmbedMessage(
        'pk_live_1',
        { visitorId: 'vis-1', message: 'Oi' },
        vi.fn(),
      );

      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.status).toBe(0);
        expect(result.message.length).toBeGreaterThan(0);
      }
    });
  });
});
