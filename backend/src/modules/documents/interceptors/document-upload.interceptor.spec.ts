import {
  BadRequestException,
  type CallHandler,
  type ExecutionContext,
  InternalServerErrorException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { of } from 'rxjs';
import { DocumentUploadInterceptor } from './document-upload.interceptor.js';

const dummyContext = {} as ExecutionContext;
const dummyNext: CallHandler = { handle: () => of('ok') };

describe('DocumentUploadInterceptor', () => {
  it('maps PayloadTooLargeException from multer to 413 Arquivo maior que 10 MB.', async () => {
    const interceptor = new DocumentUploadInterceptor();
    vi.spyOn(interceptor.filesInterceptor, 'intercept').mockRejectedValueOnce(
      new PayloadTooLargeException('File too large'),
    );

    await expect(
      interceptor.intercept(dummyContext, dummyNext),
    ).rejects.toThrow(new PayloadTooLargeException('Arquivo maior que 10 MB.'));
  });

  it('maps multer too-many-files BadRequestException to 400 Envie no máximo 5 arquivos por vez.', async () => {
    const interceptor = new DocumentUploadInterceptor();
    vi.spyOn(interceptor.filesInterceptor, 'intercept').mockRejectedValueOnce(
      new BadRequestException('Unexpected field - files'),
    );

    await expect(
      interceptor.intercept(dummyContext, dummyNext),
    ).rejects.toThrow(
      new BadRequestException('Envie no máximo 5 arquivos por vez.'),
    );

    vi.spyOn(interceptor.filesInterceptor, 'intercept').mockRejectedValueOnce(
      new BadRequestException('Too many files'),
    );

    await expect(
      interceptor.intercept(dummyContext, dummyNext),
    ).rejects.toThrow(
      new BadRequestException('Envie no máximo 5 arquivos por vez.'),
    );
  });

  it('rethrows other errors unchanged', async () => {
    const interceptor = new DocumentUploadInterceptor();
    const otherError = new InternalServerErrorException('Unexpected failure');
    vi.spyOn(interceptor.filesInterceptor, 'intercept').mockRejectedValueOnce(
      otherError,
    );

    await expect(
      interceptor.intercept(dummyContext, dummyNext),
    ).rejects.toBe(otherError);
  });

  it('passes through the observable when the delegate succeeds', async () => {
    const interceptor = new DocumentUploadInterceptor();
    const expected$ = of({ ok: true });
    vi.spyOn(interceptor.filesInterceptor, 'intercept').mockResolvedValueOnce(
      expected$,
    );

    const result$ = await interceptor.intercept(dummyContext, dummyNext);
    expect(result$).toBe(expected$);
  });
});
