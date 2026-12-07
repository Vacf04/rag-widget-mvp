import { describe, expect, it } from 'vitest';
import { allowedOriginSchema } from '@/features/widget/schemas/allowed-origin-schema';
import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ORIGIN_LENGTH,
} from '@/features/widget/utils/widget-snippet';

describe('allowedOriginSchema', () => {
  it('accepts valid https and http origins including uppercase, spaces, ports, and trailing slash', () => {
    expect(
      allowedOriginSchema.safeParse({ origin: 'https://meusite.com' }).success,
    ).toBe(true);
    expect(
      allowedOriginSchema.safeParse({
        origin: '  HTTPS://App.Example.COM:443/  ',
      }).success,
    ).toBe(true);
    expect(
      allowedOriginSchema.safeParse({ origin: 'http://localhost:3000/' })
        .success,
    ).toBe(true);
  });

  it('rejects empty and whitespace-only origins with the expected message', () => {
    for (const origin of ['', '   ']) {
      const result = allowedOriginSchema.safeParse({ origin });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(INVALID_ORIGIN_MESSAGE);
      }
    }
  });

  it('rejects origins with paths, queries, or fragments', () => {
    for (const origin of [
      'https://example.com/contato',
      'https://example.com/?a=1',
      'https://example.com/#top',
    ]) {
      const result = allowedOriginSchema.safeParse({ origin });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(INVALID_ORIGIN_MESSAGE);
      }
    }
  });

  it('rejects wildcards, credentials, and non-http(s) schemes', () => {
    for (const origin of [
      'https://*.example.com',
      'https://user:pass@example.com',
      'ftp://example.com',
      'javascript:alert(1)',
    ]) {
      const result = allowedOriginSchema.safeParse({ origin });
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues[0]?.message).toBe(INVALID_ORIGIN_MESSAGE);
      }
    }
  });

  it('rejects origins longer than 255 characters', () => {
    const overLimit = `https://${'a'.repeat(MAX_ORIGIN_LENGTH)}.com`;
    const result = allowedOriginSchema.safeParse({ origin: overLimit });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toBe(INVALID_ORIGIN_MESSAGE);
    }
  });
});
