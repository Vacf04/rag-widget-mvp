'use client';

import { AlertCircle, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { EmbedChatComposer } from '@/features/embed/components/embed-chat-composer';
import { EmbedChatHeader } from '@/features/embed/components/embed-chat-header';
import { EmbedMessageList } from '@/features/embed/components/embed-message-list';
import {
  getEmbedMessages,
  streamEmbedMessage,
} from '@/features/embed/services/embed-chat-client';
import type { EmbedChatStatus, EmbedMessage } from '@/features/embed/types';
import { getOrCreateVisitorId } from '@/features/embed/utils/visitor-id';

const UNAUTHORIZED_ORIGIN_MESSAGE =
  'Este site não está autorizado a usar este chat.';

export interface EmbedChatProps {
  publicKey: string;
  tenantName: string;
}

export function EmbedChat({ publicKey, tenantName }: EmbedChatProps) {
  const [status, setStatus] = useState<EmbedChatStatus>('loading');
  const [messages, setMessages] = useState<EmbedMessage[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);

  const visitorIdRef = useRef<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const getVisitorId = useCallback(() => {
    if (!visitorIdRef.current) {
      visitorIdRef.current = getOrCreateVisitorId(publicKey);
    }
    return visitorIdRef.current;
  }, [publicKey]);

  const loadHistory = useCallback(async () => {
    setStatus('loading');
    setErrorMessage(null);
    setFailedMessage(null);

    const visitorId = getVisitorId();
    const response = await getEmbedMessages(publicKey, visitorId);

    if (response.success && response.data) {
      setMessages(response.data.messages);
      setStatus('ready');
      return;
    }

    if (response.status === 403) {
      setStatus('unauthorized');
      return;
    }

    setErrorMessage(
      response.message || 'Não foi possível carregar o histórico.',
    );
    setStatus('error');
  }, [getVisitorId, publicKey]);

  useEffect(() => {
    let active = true;

    async function init() {
      const visitorId = getVisitorId();
      const response = await getEmbedMessages(publicKey, visitorId);

      if (!active) {
        return;
      }

      if (response.success && response.data) {
        setMessages(response.data.messages);
        setStatus('ready');
        return;
      }

      if (response.status === 403) {
        setStatus('unauthorized');
        return;
      }

      setErrorMessage(
        response.message || 'Não foi possível carregar o histórico.',
      );
      setStatus('error');
    }

    void init();

    return () => {
      active = false;
      abortControllerRef.current?.abort();
    };
  }, [getVisitorId, publicKey]);

  const sendToStream = useCallback(
    async (text: string, appendUserBubble: boolean) => {
      if (appendUserBubble) {
        const optimisticUserMessage: EmbedMessage = {
          id: `temp-user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          role: 'user',
          content: text,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, optimisticUserMessage]);
      }

      setErrorMessage(null);
      setFailedMessage(null);
      setStreamingText('');
      setStatus('streaming');

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      let completed = false;
      let streamFailed = false;

      const result = await streamEmbedMessage(
        publicKey,
        { visitorId: getVisitorId(), message: text },
        (event) => {
          if (event.type === 'delta') {
            setStreamingText((prev) => prev + event.text);
            return;
          }

          if (event.type === 'done') {
            completed = true;
            setMessages((prev) => [
              ...prev,
              {
                id: event.messageId,
                role: 'assistant',
                content: event.content,
                createdAt: new Date().toISOString(),
              },
            ]);
            setStreamingText('');
            setStatus('ready');
            return;
          }

          if (event.type === 'error') {
            streamFailed = true;
            setStreamingText('');
            setErrorMessage(
              event.message || 'Não foi possível gerar a resposta.',
            );
            setFailedMessage(text);
            setStatus('error');
          }
        },
        controller.signal,
      );

      if (controller.signal.aborted) {
        return;
      }

      if (!result.ok) {
        setStreamingText('');
        if (result.status === 403) {
          setStatus('unauthorized');
          return;
        }
        setErrorMessage(result.message);
        setFailedMessage(text);
        setStatus('error');
        return;
      }

      if (!completed && !streamFailed) {
        setStreamingText('');
        setErrorMessage(
          'A conexão foi encerrada inesperadamente. Tente novamente.',
        );
        setFailedMessage(text);
        setStatus('error');
      }
    },
    [getVisitorId, publicKey],
  );

  function handleSend(text: string) {
    void sendToStream(text, true);
  }

  function handleRetry() {
    if (failedMessage) {
      void sendToStream(failedMessage, false);
      return;
    }

    void loadHistory();
  }

  const isComposerDisabled =
    status === 'loading' ||
    status === 'streaming' ||
    status === 'unauthorized';

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-background text-foreground">
      <EmbedChatHeader tenantName={tenantName} />

      <EmbedMessageList
        messages={messages}
        isLoadingHistory={status === 'loading'}
        isStreaming={status === 'streaming'}
        streamingText={streamingText}
      />

      {status === 'unauthorized' ? (
        <div
          role="alert"
          className="flex shrink-0 items-center gap-2 border-t border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <AlertCircle className="size-4 shrink-0" />
          <span>{UNAUTHORIZED_ORIGIN_MESSAGE}</span>
        </div>
      ) : null}

      {status === 'error' && errorMessage ? (
        <div
          role="alert"
          className="flex shrink-0 items-center justify-between gap-2 border-t border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle className="size-4 shrink-0" />
            <span className="break-words">{errorMessage}</span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRetry}
            className="h-7 shrink-0 px-2 text-xs"
          >
            <RotateCcw className="size-3" />
            Tentar novamente
          </Button>
        </div>
      ) : null}

      <EmbedChatComposer onSend={handleSend} disabled={isComposerDisabled} />
    </div>
  );
}
