import type { LlmHistoryMessage } from '../../../infra/ai/interfaces/llm.interface.js';

export type ChatMessageRole = 'user' | 'assistant';

export interface WidgetConfigPublicView {
  tenantName: string;
  allowedOrigins: string[];
}

export interface WidgetMessageView {
  id: string;
  role: ChatMessageRole;
  content: string;
  createdAt: Date;
}

export interface WidgetHistoryView {
  conversationId: string | null;
  tenantName: string;
  messages: WidgetMessageView[];
}

export type WidgetSseEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; conversationId: string; messageId: string; content: string }
  | { type: 'error'; message: string };

export type PreparedWidgetReply =
  | {
      mode: 'fallback';
      tenantId: string;
      conversationId: string;
      userMessage: string;
      fallbackContent: string;
    }
  | {
      mode: 'llm';
      tenantId: string;
      conversationId: string;
      userMessage: string;
      systemPrompt: string;
      history: LlmHistoryMessage[];
    };

export interface PersistMessagePairInput {
  tenantId: string;
  conversationId: string;
  userContent: string;
  assistantContent: string;
}

export interface PersistedAssistantMessage {
  conversationId: string;
  messageId: string;
  content: string;
}
