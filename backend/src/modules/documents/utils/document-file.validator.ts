import {
  BadRequestException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { extname } from 'node:path';
import type { UploadedDocumentFile } from '../interfaces/document.interface.js';

export const MAX_FILES = 5;
export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export type DocumentExtension = '.pdf' | '.txt' | '.md';

const ALLOWED_EXTENSIONS = new Set<string>(['.pdf', '.txt', '.md']);
const PDF_MAGIC = '%PDF-';

const UNSUPPORTED_TYPE_MESSAGE =
  'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.';

export function getDocumentExtension(name: string): DocumentExtension {
  const ext = extname(name).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new BadRequestException(UNSUPPORTED_TYPE_MESSAGE);
  }
  return ext as DocumentExtension;
}

export function validateDocumentFiles(files: UploadedDocumentFile[]): void {
  if (!files || files.length === 0) {
    throw new BadRequestException('Envie ao menos um arquivo.');
  }

  if (files.length > MAX_FILES) {
    throw new BadRequestException('Envie no máximo 5 arquivos por vez.');
  }

  for (const file of files) {
    if (file.size > MAX_FILE_SIZE) {
      throw new PayloadTooLargeException('Arquivo maior que 10 MB.');
    }

    const ext = getDocumentExtension(file.originalname);

    if (ext === '.pdf') {
      const header = file.buffer.subarray(0, PDF_MAGIC.length).toString('ascii');
      if (header !== PDF_MAGIC) {
        throw new BadRequestException(UNSUPPORTED_TYPE_MESSAGE);
      }
    }
  }
}
