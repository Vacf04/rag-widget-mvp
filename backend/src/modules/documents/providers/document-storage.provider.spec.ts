import { ConfigService } from '@nestjs/config';
import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { EnvConfig } from '../../../common/config/env.config.js';
import { DocumentStorageProvider } from './document-storage.provider.js';

function createProvider(uploadDir: string): DocumentStorageProvider {
  const configService = {
    get: vi.fn().mockReturnValue(uploadDir),
  } as unknown as ConfigService<EnvConfig, true>;
  return new DocumentStorageProvider(configService);
}

describe('DocumentStorageProvider', () => {
  let tempDir: string;
  let provider: DocumentStorageProvider;

  beforeEach(async () => {
    tempDir = await mkdtemp(join(tmpdir(), 'rag-doc-storage-'));
    provider = createProvider(tempDir);
  });

  afterEach(async () => {
    await rm(tempDir, { recursive: true, force: true });
  });

  it('saves the buffer at UPLOAD_DIR/<tenantId>/<documentId><ext> and returns that path', async () => {
    const content = Buffer.from('conteúdo de teste', 'utf-8');
    const savedPath = await provider.save('tenant-1', 'doc-123', '.txt', content);

    const expectedPath = join(tempDir, 'tenant-1', 'doc-123.txt');
    expect(savedPath).toBe(expectedPath);
    const onDisk = await readFile(expectedPath);
    expect(onDisk.equals(content)).toBe(true);
  });

  it('never includes any original filename in the stored path', async () => {
    const savedPath = await provider.save(
      'tenant-2',
      'uuid-456',
      '.pdf',
      Buffer.from('%PDF-1.4\n'),
    );

    expect(savedPath).toBe(join(tempDir, 'tenant-2', 'uuid-456.pdf'));
    expect(savedPath).not.toContain('..');
  });

  it('reads back the saved file buffer', async () => {
    const content = Buffer.from('# Markdown\nOlá mundo', 'utf-8');
    const savedPath = await provider.save('tenant-1', 'doc-read', '.md', content);

    const loaded = await provider.read(savedPath);
    expect(loaded.equals(content)).toBe(true);
  });

  it('deletes the file on disk when remove is called', async () => {
    const savedPath = await provider.save(
      'tenant-1',
      'doc-del',
      '.txt',
      Buffer.from('to delete'),
    );

    await provider.remove(savedPath);
    await expect(access(savedPath)).rejects.toThrow();
  });

  it('resolves without error when removing a file that is already missing', async () => {
    const missingPath = join(tempDir, 'tenant-1', 'does-not-exist.txt');

    await expect(provider.remove(missingPath)).resolves.toBeUndefined();
  });
});
