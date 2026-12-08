import type { VectorSearchChunk } from '../../rag/interfaces/vector-search.interface.js';
import {
  buildRagSystemPrompt,
  NO_CONTEXT_FALLBACK_MESSAGE,
} from './rag-prompt.js';

describe('rag-prompt', () => {
  it('defines the exact fixed fallback message when no chunks match', () => {
    expect(NO_CONTEXT_FALLBACK_MESSAGE).toBe(
      'Desculpe, não encontrei informações suficientes na base de conhecimento para responder a essa pergunta.',
    );
  });

  it('embeds all retrieved chunk contents in order inside the system prompt', () => {
    const chunks: VectorSearchChunk[] = [
      {
        id: 'chunk-1',
        documentId: 'doc-1',
        chunkIndex: 0,
        content: 'Nosso horário de atendimento é de segunda a sexta, das 9h às 18h.',
        similarity: 0.91,
      },
      {
        id: 'chunk-2',
        documentId: 'doc-2',
        chunkIndex: 1,
        content: 'O prazo de reembolso é de até 7 dias úteis.',
        similarity: 0.78,
      },
    ];

    const prompt = buildRagSystemPrompt(chunks);

    expect(prompt).toContain(chunks[0].content);
    expect(prompt).toContain(chunks[1].content);
    expect(prompt.indexOf(chunks[0].content)).toBeLessThan(
      prompt.indexOf(chunks[1].content),
    );
  });

  it('instructs the model to answer exclusively from context and never invent facts', () => {
    const chunks: VectorSearchChunk[] = [
      {
        id: 'chunk-1',
        documentId: 'doc-1',
        chunkIndex: 0,
        content: 'Planos disponíveis: Básico e Profissional.',
        similarity: 0.85,
      },
    ];

    const prompt = buildRagSystemPrompt(chunks);

    expect(prompt).toContain('exclusivamente');
    expect(prompt).toContain('Não invente');
    expect(prompt).toContain(NO_CONTEXT_FALLBACK_MESSAGE);
  });

  it('instructs natural plain-text concise replies without chunk labels', () => {
    const chunks: VectorSearchChunk[] = [
      {
        id: 'chunk-1',
        documentId: 'doc-1',
        chunkIndex: 0,
        content: 'Plano Escala custa R$ 249,90/mês.',
        similarity: 0.85,
      },
      {
        id: 'chunk-2',
        documentId: 'doc-1',
        chunkIndex: 1,
        content: 'Teste grátis por 14 dias.',
        similarity: 0.72,
      },
    ];

    const prompt = buildRagSystemPrompt(chunks);

    expect(prompt).not.toContain('[Trecho 1]');
    expect(prompt).toContain('texto simples');
    expect(prompt).toContain('Markdown');
    expect(prompt).toContain('conciso');
  });
});
