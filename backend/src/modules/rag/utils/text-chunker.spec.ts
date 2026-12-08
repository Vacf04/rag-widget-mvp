import { chunkText } from './text-chunker.js';

describe('chunkText', () => {
  it('splits continuous text into chunks of at most 450 chars overlapping by 80', () => {
    const text = Array.from({ length: 1000 }, (_, i) =>
      String.fromCharCode(65 + (i % 26)),
    ).join('');

    const chunks = chunkText(text);

    expect(chunks).toHaveLength(3);
    expect(chunks[0]).toHaveLength(450);
    expect(chunks[1]).toHaveLength(450);
    expect(chunks[2]).toHaveLength(260);
    expect(chunks[0].slice(-80)).toBe(chunks[1].slice(0, 80));
    expect(chunks[1].slice(-80)).toBe(chunks[2].slice(0, 80));
  });

  it('prefers paragraph and word boundaries instead of cutting mid-word', () => {
    const paragraph1 = 'Plano Essencial para MEI e autônomos com controle financeiro básico.'.repeat(4);
    const paragraph2 = 'Plano Crescimento para pequenas empresas e comércio com estoque.'.repeat(4);
    const text = `${paragraph1}\n\n${paragraph2}`;

    const chunks = chunkText(text, 320, 40);

    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0]).toBe(paragraph1);
    expect(chunks[1]).toContain('Plano Crescimento');
  });

  it('returns a single trimmed chunk for short text', () => {
    expect(chunkText('  hello world  ')).toEqual(['hello world']);
  });

  it('returns an empty array for empty or whitespace-only input', () => {
    expect(chunkText('')).toEqual([]);
    expect(chunkText('   \n\t\r\n   ')).toEqual([]);
  });

  it('drops whitespace-only chunks', () => {
    const text = `${'a'.repeat(800)}${' '.repeat(1200)}${'b'.repeat(200)}`;
    const chunks = chunkText(text, 1000, 200);

    expect(chunks.length).toBeGreaterThan(0);
    for (const chunk of chunks) {
      expect(chunk.trim().length).toBeGreaterThan(0);
    }
    expect(chunks[0]).toBe('a'.repeat(800));
    expect(chunks[chunks.length - 1]).toBe('b'.repeat(200));
  });

  it('normalizes CRLF line endings to LF', () => {
    const chunks = chunkText('linha 1\r\nlinha 2\r\nlinha 3');

    expect(chunks).toEqual(['linha 1\nlinha 2\nlinha 3']);
  });
});
