import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmbedHistoryResponse, EmbedSseEvent } from '@/features/embed/types';
import type { ApiResponse } from '@/types/api';

const mockGetOrCreateVisitorId = vi.fn();
const mockGetEmbedMessages = vi.fn();
const mockStreamEmbedMessage = vi.fn();

vi.mock('@/features/embed/utils/visitor-id', () => ({
  getOrCreateVisitorId: (...args: unknown[]) =>
    mockGetOrCreateVisitorId(...args),
}));

vi.mock('@/features/embed/services/embed-chat-client', () => ({
  getEmbedMessages: (...args: unknown[]) => mockGetEmbedMessages(...args),
  streamEmbedMessage: (...args: unknown[]) => mockStreamEmbedMessage(...args),
}));

import { EmbedChat } from '@/features/embed/components/embed-chat';

function makeHistoryResponse(
  messages: EmbedHistoryResponse['messages'] = [],
): ApiResponse<EmbedHistoryResponse> {
  return {
    success: true,
    status: 200,
    message: 'OK',
    error: null,
    data: {
      conversationId: messages.length > 0 ? 'conv-1' : null,
      tenantName: 'Acme Corp',
      messages,
    },
    meta: null,
  };
}

describe('EmbedChat', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetOrCreateVisitorId.mockReturnValue('visitor-123');
  });

  it('shows loading state and disables composer while fetching history', async () => {
    let resolveHistory!: (value: ApiResponse<EmbedHistoryResponse>) => void;
    mockGetEmbedMessages.mockReturnValueOnce(
      new Promise<ApiResponse<EmbedHistoryResponse>>((resolve) => {
        resolveHistory = resolve;
      }),
    );

    render(<EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />);

    expect(screen.getByText('Carregando mensagens...')).toBeInTheDocument();
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();
    expect(
      screen.getByRole('button', { name: 'Enviar mensagem' }),
    ).toBeDisabled();

    await act(async () => {
      resolveHistory(makeHistoryResponse([]));
    });

    expect(
      await screen.findByText('Olá! Como posso ajudar você hoje?'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Mensagem')).toBeEnabled();
  });

  it('loads and renders persisted history messages for the visitor', async () => {
    mockGetEmbedMessages.mockResolvedValueOnce(
      makeHistoryResponse([
        {
          id: 'm1',
          role: 'user',
          content: 'Vocês aceitam Pix?',
          createdAt: '2026-12-08T10:00:00.000Z',
        },
        {
          id: 'm2',
          role: 'assistant',
          content: 'Sim, aceitamos Pix com aprovação imediata.',
          createdAt: '2026-12-08T10:00:02.000Z',
        },
      ]),
    );

    render(<EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />);

    expect(await screen.findByText('Vocês aceitam Pix?')).toBeInTheDocument();
    expect(
      screen.getByText('Sim, aceitamos Pix com aprovação imediata.'),
    ).toBeInTheDocument();
    expect(mockGetOrCreateVisitorId).toHaveBeenCalledWith('pk_acme');
    expect(mockGetEmbedMessages).toHaveBeenCalledWith('pk_acme', 'visitor-123');
  });

  it('streams assistant tokens live and re-enables composer on done', async () => {
    mockGetEmbedMessages.mockResolvedValueOnce(makeHistoryResponse([]));

    let emitEvent!: (event: EmbedSseEvent) => void;
    let resolveStream!: (result: { ok: true }) => void;

    mockStreamEmbedMessage.mockImplementationOnce(
      (
        _publicKey: string,
        _payload: unknown,
        onEvent: (event: EmbedSseEvent) => void,
      ) => {
        emitEvent = onEvent;
        return new Promise<{ ok: true }>((resolve) => {
          resolveStream = resolve;
        });
      },
    );

    render(<EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />);

    const input = await screen.findByLabelText('Mensagem');
    await waitFor(() => expect(input).toBeEnabled());

    fireEvent.change(input, { target: { value: 'Qual o prazo?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(screen.getByText('Qual o prazo?')).toBeInTheDocument();
    expect(screen.getByText('Digitando...')).toBeInTheDocument();
    expect(input).toBeDisabled();

    await act(async () => {
      emitEvent({ type: 'delta', text: 'O prazo é ' });
    });

    expect(screen.queryByText('Digitando...')).not.toBeInTheDocument();
    expect(screen.getByText('O prazo é')).toBeInTheDocument();

    await act(async () => {
      emitEvent({ type: 'delta', text: 'de 3 dias úteis.' });
    });

    expect(screen.getByText('O prazo é de 3 dias úteis.')).toBeInTheDocument();

    await act(async () => {
      emitEvent({
        type: 'done',
        conversationId: 'conv-1',
        messageId: 'msg-assistant-1',
        content: 'O prazo é de 3 dias úteis.',
      });
      resolveStream({ ok: true });
    });

    await waitFor(() => expect(input).toBeEnabled());
    expect(screen.getByText('O prazo é de 3 dias úteis.')).toBeInTheDocument();
    expect(
      screen.queryByTestId('embed-streaming-bubble'),
    ).not.toBeInTheDocument();
  });

  it('displays unauthorized origin message on 403 and retry banner on stream error', async () => {
    mockGetEmbedMessages.mockResolvedValueOnce({
      success: false,
      status: 403,
      message: 'Origem não autorizada.',
      error: 'Forbidden',
      data: null,
      meta: null,
    });

    const { unmount } = render(
      <EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />,
    );

    expect(
      await screen.findByText(
        'Este site não está autorizado a usar este chat.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Mensagem')).toBeDisabled();

    unmount();

    mockGetEmbedMessages.mockResolvedValueOnce(makeHistoryResponse([]));
    mockStreamEmbedMessage.mockImplementationOnce(
      async (
        _publicKey: string,
        _payload: unknown,
        onEvent: (event: EmbedSseEvent) => void,
      ) => {
        onEvent({
          type: 'error',
          message: 'Erro ao gerar resposta.',
        });
        return { ok: true };
      },
    );

    render(<EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />);

    const input = await screen.findByLabelText('Mensagem');
    await waitFor(() => expect(input).toBeEnabled());

    fireEvent.change(input, { target: { value: 'Pergunta com erro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(
      await screen.findByText('Erro ao gerar resposta.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByTestId('embed-streaming-bubble'),
    ).not.toBeInTheDocument();
  });

  it('retries failed message without duplicating user bubble', async () => {
    mockGetEmbedMessages.mockResolvedValueOnce(makeHistoryResponse([]));
    mockStreamEmbedMessage
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        message: 'Falha temporária no servidor.',
      })
      .mockImplementationOnce(
        async (
          _publicKey: string,
          _payload: unknown,
          onEvent: (event: EmbedSseEvent) => void,
        ) => {
          onEvent({ type: 'delta', text: 'Resposta recuperada!' });
          onEvent({
            type: 'done',
            conversationId: 'conv-2',
            messageId: 'msg-2',
            content: 'Resposta recuperada!',
          });
          return { ok: true };
        },
      );

    render(<EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />);

    const input = await screen.findByLabelText('Mensagem');
    await waitFor(() => expect(input).toBeEnabled());

    fireEvent.change(input, { target: { value: 'Tentar de novo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar mensagem' }));

    expect(
      await screen.findByText('Falha temporária no servidor.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    expect(await screen.findByText('Resposta recuperada!')).toBeInTheDocument();
    expect(screen.getAllByText('Tentar de novo')).toHaveLength(1);
    expect(
      screen.queryByText('Falha temporária no servidor.'),
    ).not.toBeInTheDocument();
  });

  it('keeps header and composer outside the scrollable message list', async () => {
    mockGetEmbedMessages.mockResolvedValueOnce(makeHistoryResponse([]));

    const { container } = render(
      <EmbedChat publicKey="pk_acme" tenantName="Acme Corp" />,
    );

    await screen.findByText('Olá! Como posso ajudar você hoje?');

    const root = container.firstElementChild;
    const header = container.querySelector('header');
    const messageList = screen.getByTestId('embed-message-list');
    const composer = container.querySelector('form');

    expect(root).toHaveClass('h-dvh', 'flex', 'flex-col', 'overflow-hidden');
    expect(messageList).toHaveClass('flex-1', 'overflow-y-auto');
    expect(header).not.toBeNull();
    expect(composer).not.toBeNull();
    expect(messageList.contains(header)).toBe(false);
    expect(messageList.contains(composer)).toBe(false);
  });
});
