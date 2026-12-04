import {
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import type { UploadedDocumentFile } from '../interfaces/document.interface.js';
import {
  getDocumentExtension,
  MAX_FILE_SIZE,
  MAX_FILES,
  validateDocumentFiles,
} from './document-file.validator.js';

function makeFile(
  originalname: string,
  content: Buffer | string = 'hello world',
  sizeOverride?: number,
): UploadedDocumentFile {
  const buffer = Buffer.isBuffer(content)
    ? content
    : Buffer.from(content, 'utf-8');
  return {
    originalname,
    buffer,
    size: sizeOverride ?? buffer.length,
  };
}

describe('document-file.validator', () => {
  it('throws 400 when no files are provided', () => {
    expect(() => validateDocumentFiles([])).toThrow(
      new BadRequestException('Envie ao menos um arquivo.'),
    );
  });

  it('throws 400 when more than 5 files are provided', () => {
    const files = Array.from({ length: MAX_FILES + 1 }, (_, i) =>
      makeFile(`doc-${i}.txt`),
    );

    expect(() => validateDocumentFiles(files)).toThrow(
      new BadRequestException('Envie no máximo 5 arquivos por vez.'),
    );
  });

  it('throws 400 for unsupported file extension (.docx)', () => {
    const files = [makeFile('valid.txt'), makeFile('report.docx')];

    expect(() => validateDocumentFiles(files)).toThrow(
      new BadRequestException(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      ),
    );
  });

  it('throws 400 for a .pdf file that does not start with %PDF-', () => {
    const files = [makeFile('fake.pdf', 'not really a pdf')];

    expect(() => validateDocumentFiles(files)).toThrow(
      new BadRequestException(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      ),
    );
  });

  it('throws 413 for a file larger than 10 MB', () => {
    const files = [makeFile('big.txt', 'a', MAX_FILE_SIZE + 1)];

    expect(() => validateDocumentFiles(files)).toThrow(
      new PayloadTooLargeException('Arquivo maior que 10 MB.'),
    );
  });

  it('accepts a file of exactly 10 MB', () => {
    const files = [makeFile('exact.txt', 'a', MAX_FILE_SIZE)];

    expect(() => validateDocumentFiles(files)).not.toThrow();
  });

  it('accepts uppercase and mixed-case .PDF, .TXT and .Md extensions', () => {
    const files = [
      makeFile('GUIDE.PDF', '%PDF-1.4\ncontent'),
      makeFile('Notes.Md', '# Heading'),
      makeFile('README.TXT', 'plain text'),
    ];

    expect(() => validateDocumentFiles(files)).not.toThrow();
    expect(getDocumentExtension('GUIDE.PDF')).toBe('.pdf');
    expect(getDocumentExtension('Notes.Md')).toBe('.md');
    expect(getDocumentExtension('README.TXT')).toBe('.txt');
  });

  it('accepts up to 5 valid files including a real PDF header', () => {
    const files = Array.from({ length: MAX_FILES }, (_, i) =>
      i === 0 ? makeFile('doc.pdf', '%PDF-1.7\nbody') : makeFile(`f${i}.md`),
    );

    expect(() => validateDocumentFiles(files)).not.toThrow();
  });
});
