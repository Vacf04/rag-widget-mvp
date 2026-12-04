import { Injectable } from '@nestjs/common';
import { extractText } from 'unpdf';
import { getDocumentExtension } from '../../documents/providers/document-file.validator.js';

@Injectable()
export class TextExtractorProvider {
  async extract(buffer: Buffer, filename: string): Promise<string> {
    const ext = getDocumentExtension(filename);

    if (ext === '.pdf') {
      const { text } = await extractText(new Uint8Array(buffer), {
        mergePages: true,
      });
      return text;
    }

    return buffer.toString('utf-8');
  }
}
