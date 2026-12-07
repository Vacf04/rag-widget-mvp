import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EnvConfig } from '../../../common/config/env.config.js';
import type { DocumentExtension } from '../utils/document-file.validator.js';

@Injectable()
export class DocumentStorageProvider {
  constructor(private readonly configService: ConfigService<EnvConfig, true>) {}

  async save(
    tenantId: string,
    documentId: string,
    ext: DocumentExtension,
    buffer: Buffer,
  ): Promise<string> {
    const uploadDir = this.configService.get('UPLOAD_DIR', { infer: true });
    const tenantDir = join(uploadDir, tenantId);
    await mkdir(tenantDir, { recursive: true });

    const filePath = join(tenantDir, `${documentId}${ext}`);
    await writeFile(filePath, buffer);
    return filePath;
  }

  async read(filePath: string): Promise<Buffer> {
    return readFile(filePath);
  }

  async remove(filePath: string): Promise<void> {
    await rm(filePath, { force: true });
  }
}
