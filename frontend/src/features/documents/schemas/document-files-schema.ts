import { z } from 'zod';

export const MAX_DOCUMENT_FILES = 5;
export const MAX_DOCUMENT_FILE_SIZE = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md']);

function hasAllowedExtension(filename: string): boolean {
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex === -1) {
    return false;
  }

  return ALLOWED_EXTENSIONS.has(filename.slice(dotIndex).toLowerCase());
}

export const documentFilesSchema = z
  .array(z.instanceof(File))
  .min(1, 'Envie ao menos um arquivo.')
  .max(MAX_DOCUMENT_FILES, 'Envie no máximo 5 arquivos por vez.')
  .superRefine((files, ctx) => {
    for (const file of files) {
      if (!hasAllowedExtension(file.name)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
        });
        return;
      }

      if (file.size > MAX_DOCUMENT_FILE_SIZE) {
        ctx.addIssue({
          code: 'custom',
          message: 'Arquivo maior que 10 MB.',
        });
        return;
      }
    }
  });
