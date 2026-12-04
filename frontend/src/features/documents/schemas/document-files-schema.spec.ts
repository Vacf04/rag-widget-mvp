import { describe, expect, it } from 'vitest';
import {
  documentFilesSchema,
  MAX_DOCUMENT_FILE_SIZE,
} from '@/features/documents/schemas/document-files-schema';

function createFile(name: string, size = 16): File {
  const file = new File(['x'], name, { type: 'application/octet-stream' });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

describe('documentFilesSchema', () => {
  it('rejects each invalid selection with the backend message', () => {
    const emptyResult = documentFilesSchema.safeParse([]);
    expect(emptyResult.success).toBe(false);
    if (!emptyResult.success) {
      expect(emptyResult.error.issues[0]?.message).toBe(
        'Envie ao menos um arquivo.',
      );
    }

    const tooMany = Array.from({ length: 6 }, (_, i) =>
      createFile(`doc-${i}.txt`),
    );
    const tooManyResult = documentFilesSchema.safeParse(tooMany);
    expect(tooManyResult.success).toBe(false);
    if (!tooManyResult.success) {
      expect(tooManyResult.error.issues[0]?.message).toBe(
        'Envie no máximo 5 arquivos por vez.',
      );
    }

    const unsupportedResult = documentFilesSchema.safeParse([
      createFile('manual.docx'),
    ]);
    expect(unsupportedResult.success).toBe(false);
    if (!unsupportedResult.success) {
      expect(unsupportedResult.error.issues[0]?.message).toBe(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      );
    }

    const oversizedResult = documentFilesSchema.safeParse([
      createFile('large.pdf', MAX_DOCUMENT_FILE_SIZE + 1),
    ]);
    expect(oversizedResult.success).toBe(false);
    if (!oversizedResult.success) {
      expect(oversizedResult.error.issues[0]?.message).toBe(
        'Arquivo maior que 10 MB.',
      );
    }
  });

  it('accepts 1 to 5 valid pdf, txt and md files', () => {
    const result = documentFilesSchema.safeParse([
      createFile('guide.pdf'),
      createFile('faq.txt'),
      createFile('readme.md'),
    ]);

    expect(result.success).toBe(true);
  });

  it('accepts uppercase extensions like .PDF and .Md', () => {
    const result = documentFilesSchema.safeParse([
      createFile('MANUAL.PDF'),
      createFile('Notes.Md'),
      createFile('LOG.TXT'),
    ]);

    expect(result.success).toBe(true);
  });

  it('accepts a file of exactly 10 MB', () => {
    const result = documentFilesSchema.safeParse([
      createFile('exact-limit.pdf', MAX_DOCUMENT_FILE_SIZE),
    ]);

    expect(result.success).toBe(true);
  });

  it('rejects a batch when one of the files has an unsupported extension', () => {
    const result = documentFilesSchema.safeParse([
      createFile('ok.txt'),
      createFile('bad.png'),
    ]);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      );
    }
  });
});
