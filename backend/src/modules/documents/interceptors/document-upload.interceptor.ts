import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import {
  MAX_FILE_SIZE,
  MAX_FILES,
} from '../providers/document-file.validator.js';

const BaseFilesInterceptor = FilesInterceptor('files', MAX_FILES, {
  limits: { fileSize: MAX_FILE_SIZE },
});

function isTooManyFilesError(error: BadRequestException): boolean {
  const message = error.message.toLowerCase();
  return (
    message.includes('unexpected field') ||
    message.includes('unexpected file field') ||
    message.includes('too many files')
  );
}

@Injectable()
export class DocumentUploadInterceptor implements NestInterceptor {
  readonly filesInterceptor: NestInterceptor = new BaseFilesInterceptor();

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<unknown>> {
    try {
      return await this.filesInterceptor.intercept(context, next);
    } catch (error) {
      if (error instanceof PayloadTooLargeException) {
        throw new PayloadTooLargeException('Arquivo maior que 10 MB.');
      }

      if (error instanceof BadRequestException && isTooManyFilesError(error)) {
        throw new BadRequestException('Envie no máximo 5 arquivos por vez.');
      }

      throw error;
    }
  }
}
