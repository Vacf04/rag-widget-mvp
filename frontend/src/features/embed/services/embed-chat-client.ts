import { env } from '@/lib/env';
import type {
  EmbedHistoryResponse,
  EmbedSseEvent,
  SendEmbedMessagePayload,
} from '@/features/embed/types';
import { parseSseStream } from '@/features/embed/utils/sse-parser';
import type { ApiResponse } from '@/types/api';

// SPEC_DEVIATION: getEmbedMessages uses browser fetch with env.NEXT_PUBLIC_API_URL
// instead of importing @/lib/api-client.
// Reason: @/lib/api-client imports `cookies` from `next/headers` (server-only),
// which fails Next.js compilation when imported from a Client Component (`EmbedChat`).
// Browser fetch also ensures the browser attaches the real `Origin` header required
// by backend Origin validation on public widget endpoints.

function getPublicApiBaseUrl(): string {
  return env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
}

function extractMessage(raw: Record<string, unknown>, fallback: string): string {
  const rawMessage = raw.message;
  if (Array.isArray(rawMessage)) {
    return rawMessage.join(', ');
  }
  if (typeof rawMessage === 'string' && rawMessage.trim().length > 0) {
    return rawMessage;
  }
  return fallback;
}

export async function getEmbedMessages(
  publicKey: string,
  visitorId: string,
): Promise<ApiResponse<EmbedHistoryResponse>> {
  try {
    const url = new URL(
      `${getPublicApiBaseUrl()}/chat/widget/${encodeURIComponent(publicKey)}/messages`,
    );
    url.searchParams.set('visitorId', visitorId);

    const response = await fetch(url.toString(), {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
      },
    });

    const contentType = response.headers.get('content-type');
    if (!contentType || !contentType.includes('application/json')) {
      return {
        success: false,
        status: response.status,
        message: `Erro na resposta do servidor (Status ${response.status})`,
        error: `O servidor retornou uma resposta inesperada (Status ${response.status}).`,
        data: null,
        meta: null,
      };
    }

    const rawData = (await response.json()) as Record<string, unknown>;

    return {
      success: (rawData.success as boolean) ?? false,
      status: (rawData.status as number) ?? response.status,
      message: extractMessage(rawData, ''),
      error: (rawData.error as ApiResponse<EmbedHistoryResponse>['error']) ?? null,
      data: (rawData.data as EmbedHistoryResponse) ?? null,
      meta: (rawData.meta as ApiResponse<EmbedHistoryResponse>['meta']) ?? null,
    };
  } catch {
    return {
      success: false,
      status: 500,
      message: 'Erro de conexão',
      error:
        'Não foi possível se comunicar com o servidor no momento. Tente novamente mais tarde.',
      data: null,
      meta: null,
    };
  }
}

export type StreamEmbedMessageResult =
  | { ok: true }
  | { ok: false; status: number; message: string };

export async function streamEmbedMessage(
  publicKey: string,
  payload: SendEmbedMessagePayload,
  onEvent: (event: EmbedSseEvent) => void,
  signal?: AbortSignal,
): Promise<StreamEmbedMessageResult> {
  try {
    const url = `${getPublicApiBaseUrl()}/chat/widget/${encodeURIComponent(publicKey)}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!response.ok) {
      let message = `Erro ao enviar mensagem (Status ${response.status}).`;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        try {
          const rawError = (await response.json()) as Record<string, unknown>;
          message = extractMessage(rawError, message);
        } catch {
          // keep default message
        }
      }
      return {
        ok: false,
        status: response.status,
        message,
      };
    }

    if (!response.body) {
      return {
        ok: false,
        status: response.status,
        message: 'Resposta sem corpo de streaming.',
      };
    }

    await parseSseStream(response.body, onEvent);
    return { ok: true };
  } catch (error: unknown) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return {
        ok: false,
        status: 0,
        message: 'Requisição cancelada.',
      };
    }

    return {
      ok: false,
      status: 0,
      message:
        'Não foi possível se comunicar com o servidor no momento. Tente novamente.',
    };
  }
}
