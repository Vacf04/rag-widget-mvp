export interface LlmHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StreamChatInput {
  systemPrompt: string;
  history: LlmHistoryMessage[];
  userMessage: string;
  abortSignal?: AbortSignal;
}
