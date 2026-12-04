import { TextExtractorProvider } from './text-extractor.provider.js';

function buildMinimalPdf(text: string): Buffer {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
  const stream = `BT /F1 12 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const offsets: number[] = [];
  let body = header;

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, 'ascii'));
    body += obj;
  }

  const xrefOffset = Buffer.byteLength(body, 'ascii');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }

  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(body + xref + trailer, 'ascii');
}

describe('TextExtractorProvider', () => {
  const provider = new TextExtractorProvider();

  it('extracts exact UTF-8 text from .txt files preserving accents', async () => {
    const content = 'Olá, ação e documentação técnica!';
    const result = await provider.extract(
      Buffer.from(content, 'utf-8'),
      'manual.txt',
    );

    expect(result).toBe(content);
  });

  it('extracts exact UTF-8 text from .md files preserving accents', async () => {
    const content = '# Título\n\nConteúdo em **português** com acentuação.';
    const result = await provider.extract(
      Buffer.from(content, 'utf-8'),
      'README.MD',
    );

    expect(result).toBe(content);
  });

  it('extracts text from a PDF buffer using unpdf', async () => {
    const pdfBuffer = buildMinimalPdf('Guia de integracao RAG');
    const result = await provider.extract(pdfBuffer, 'guia.pdf');

    expect(result).toContain('Guia de integracao RAG');
  });
});
