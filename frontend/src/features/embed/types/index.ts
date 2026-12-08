export interface EmbedConfig {
  tenantName: string;
  allowedOrigins: string[];
}

export type EmbedMessageRole = 'user' | 'assistant';

export interface EmbedMessage {
  id: string;
  role: EmbedMessageRole;
  content: string;
  createdAt: string;
}

export interface EmbedHistoryResponse {
  conversationId: string | null;
  tenantName: string;
  messages: EmbedMessage[];
}

export type EmbedSseEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; conversationId: string; messageId: string; content: string }
  | { type: 'error'; message: string };

export interface SendEmbedMessagePayload {
  visitorId: string;
  message: string;
}

export type EmbedChatStatus =
  | 'loading'
  | 'ready'
  | 'streaming'
  | 'unauthorized'
  | 'error';

export interface EmbedChatState {
  status: EmbedChatStatus;
  conversationId: string | null;
  messages: EmbedMessage[];
  streamingText: string;
  errorMessage: string | null;
}
