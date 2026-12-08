import type { VectorSearchChunk } from '../../rag/interfaces/vector-search.interface.js';

export const NO_CONTEXT_FALLBACK_MESSAGE =
  'Desculpe, não encontrei informações suficientes na base de conhecimento para responder a essa pergunta.';

export function buildRagSystemPrompt(
  chunks: readonly VectorSearchChunk[],
): string {
  const formattedContext = chunks
    .map((chunk, index) => `[Trecho ${index + 1}]\n${chunk.content}`)
    .join('\n\n');

  return [
    'Você é um assistente de atendimento ao cliente.',
    'Responda às perguntas do visitante exclusivamente com base no contexto da base de conhecimento fornecido abaixo.',
    'Não invente informações, não use conhecimento externo e não faça suposições além do contexto.',
    `Se o contexto não contiver informações suficientes para responder à pergunta, responda exatamente: "${NO_CONTEXT_FALLBACK_MESSAGE}"`,
    'Seja claro, objetivo e educado.',
    '',
    'Contexto da base de conhecimento:',
    formattedContext,
  ].join('\n');
}
