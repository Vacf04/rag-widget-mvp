'use client';

import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { EmbedMarkdownContent } from '@/features/embed/components/embed-markdown-content';
import type { EmbedMessage } from '@/features/embed/types';
import { cn } from '@/lib/utils';

const WELCOME_MESSAGE = 'Olá! Como posso ajudar você hoje?';

export interface EmbedMessageListProps {
  messages: EmbedMessage[];
  isLoadingHistory: boolean;
  isStreaming: boolean;
  streamingText: string;
}

export function EmbedMessageList({
  messages,
  isLoadingHistory,
  isStreaming,
  streamingText,
}: EmbedMessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'auto' });
    }
  }, [messages, isStreaming, streamingText]);

  return (
    <div
      data-testid="embed-message-list"
      role="log"
      aria-live="polite"
      className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden bg-background px-4 py-4"
    >
      {isLoadingHistory ? (
        <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          <span>Carregando mensagens...</span>
        </div>
      ) : (
        <>
          {messages.length === 0 && !isStreaming ? (
            <div className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm text-foreground break-words">
              {WELCOME_MESSAGE}
            </div>
          ) : null}

          {messages.map((message) => (
            <div
              key={message.id}
              data-testid="embed-message-bubble"
              className={cn(
                'max-w-[85%] rounded-lg px-3 py-2 text-sm break-words',
                message.role === 'user'
                  ? 'ml-auto whitespace-pre-wrap bg-primary text-primary-foreground'
                  : 'bg-muted text-foreground',
              )}
            >
              {message.role === 'assistant' ? (
                <EmbedMarkdownContent content={message.content} />
              ) : (
                message.content
              )}
            </div>
          ))}

          {isStreaming ? (
            <div
              data-testid="embed-streaming-bubble"
              className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-sm text-foreground break-words"
            >
              {streamingText.length > 0 ? (
                <EmbedMarkdownContent content={streamingText} />
              ) : (
                'Digitando...'
              )}
            </div>
          ) : null}

          <div ref={bottomRef} />
        </>
      )}
    </div>
  );
}
