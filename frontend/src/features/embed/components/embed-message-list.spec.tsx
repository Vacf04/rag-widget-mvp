import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmbedMessageList } from '@/features/embed/components/embed-message-list';
import type { EmbedMessage } from '@/features/embed/types';

describe('EmbedMessageList', () => {
  it('shows loading state while history is being fetched', () => {
    render(
      <EmbedMessageList
        messages={[]}
        isLoadingHistory={true}
        isStreaming={false}
        streamingText=""
      />,
    );

    expect(screen.getByText('Carregando mensagens...')).toBeInTheDocument();
    expect(
      screen.queryByText('Olá! Como posso ajudar você hoje?'),
    ).not.toBeInTheDocument();
  });

  it('renders welcome bubble when history is empty', () => {
    render(
      <EmbedMessageList
        messages={[]}
        isLoadingHistory={false}
        isStreaming={false}
        streamingText=""
      />,
    );

    const welcomeBubble = screen.getByText('Olá! Como posso ajudar você hoje?');
    expect(welcomeBubble).toBeInTheDocument();
    expect(welcomeBubble).toHaveClass('bg-muted', 'text-foreground');
  });

  it('renders user and assistant messages in chronological order', () => {
    const messages: EmbedMessage[] = [
      {
        id: 'm1',
        role: 'user',
        content: 'Qual o prazo de entrega?',
        createdAt: '2026-12-08T10:00:00.000Z',
      },
      {
        id: 'm2',
        role: 'assistant',
        content: 'O prazo médio é de 2 a 4 dias úteis.',
        createdAt: '2026-12-08T10:00:05.000Z',
      },
      {
        id: 'm3',
        role: 'user',
        content: 'Vocês entregam no sábado?',
        createdAt: '2026-12-08T10:01:00.000Z',
      },
    ];

    render(
      <EmbedMessageList
        messages={messages}
        isLoadingHistory={false}
        isStreaming={false}
        streamingText=""
      />,
    );

    const bubbles = screen.getAllByTestId('embed-message-bubble');
    expect(bubbles).toHaveLength(3);
    expect(bubbles[0]).toHaveTextContent('Qual o prazo de entrega?');
    expect(bubbles[0]).toHaveClass('bg-primary', 'text-primary-foreground');
    expect(bubbles[1]).toHaveTextContent(
      'O prazo médio é de 2 a 4 dias úteis.',
    );
    expect(bubbles[1]).toHaveClass('bg-muted', 'text-foreground');
    expect(bubbles[2]).toHaveTextContent('Vocês entregam no sábado?');
    expect(bubbles[2]).toHaveClass('bg-primary', 'text-primary-foreground');
  });

  it('shows typing indicator while streaming before first token arrives', () => {
    render(
      <EmbedMessageList
        messages={[
          {
            id: 'm1',
            role: 'user',
            content: 'Oi',
            createdAt: '2026-12-08T10:00:00.000Z',
          },
        ]}
        isLoadingHistory={false}
        isStreaming={true}
        streamingText=""
      />,
    );

    const streamingBubble = screen.getByText('Digitando...');
    expect(streamingBubble).toBeInTheDocument();
    expect(streamingBubble).toHaveClass('bg-muted', 'text-foreground');
  });

  it('renders live streaming text instead of typing indicator once tokens arrive', () => {
    render(
      <EmbedMessageList
        messages={[
          {
            id: 'm1',
            role: 'user',
            content: 'Oi',
            createdAt: '2026-12-08T10:00:00.000Z',
          },
        ]}
        isLoadingHistory={false}
        isStreaming={true}
        streamingText="Olá! Posso ajudar com"
      />,
    );

    expect(screen.queryByText('Digitando...')).not.toBeInTheDocument();
    const streamingBubble = screen.getByTestId('embed-streaming-bubble');
    expect(streamingBubble).toHaveTextContent('Olá! Posso ajudar com');
    expect(streamingBubble).toHaveClass('bg-muted', 'text-foreground');
  });
});
