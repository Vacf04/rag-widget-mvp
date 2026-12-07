import { describe, expect, it } from 'vitest';
import {
  buildWidgetSnippet,
  MAX_ORIGIN_LENGTH,
  normalizeOriginInput,
} from '@/features/widget/utils/widget-snippet';

describe('buildWidgetSnippet', () => {
  it('builds the exact embed script tag with appUrl and publicKey', () => {
    expect(buildWidgetSnippet('https://app.example.com', 'pk_live_123')).toBe(
      '<script src="https://app.example.com/widget.js" data-tenant-key="pk_live_123" async></script>',
    );
  });

  it('strips trailing slashes and surrounding whitespace from appUrl', () => {
    expect(buildWidgetSnippet('  http://localhost:3000///  ', 'pk_test')).toBe(
      '<script src="http://localhost:3000/widget.js" data-tenant-key="pk_test" async></script>',
    );
  });
});

describe('normalizeOriginInput', () => {
  it('trims and normalizes valid https and http origins including default ports and trailing slash', () => {
    expect(normalizeOriginInput('  HTTPS://App.Example.COM:443/  ')).toBe(
      'https://app.example.com',
    );
    expect(normalizeOriginInput('HTTP://EXAMPLE.COM:80/')).toBe(
      'http://example.com',
    );
  });

  it('preserves explicit non-default ports', () => {
    expect(normalizeOriginInput('http://localhost:3000/')).toBe(
      'http://localhost:3000',
    );
    expect(normalizeOriginInput('https://staging.example.com:8443')).toBe(
      'https://staging.example.com:8443',
    );
  });

  it('rejects empty strings, whitespace-only strings, and strings longer than 255 characters', () => {
    expect(normalizeOriginInput('')).toBeNull();
    expect(normalizeOriginInput('   ')).toBeNull();
    const overLimit = `https://${'a'.repeat(MAX_ORIGIN_LENGTH)}.com`;
    expect(normalizeOriginInput(overLimit)).toBeNull();
  });

  it('rejects non-http(s) schemes and malformed URLs', () => {
    expect(normalizeOriginInput('ftp://example.com')).toBeNull();
    expect(normalizeOriginInput('javascript:alert(1)')).toBeNull();
    expect(normalizeOriginInput('example.com')).toBeNull();
  });

  it('rejects wildcards, paths, query strings, hashes, and user credentials', () => {
    expect(normalizeOriginInput('https://*.example.com')).toBeNull();
    expect(normalizeOriginInput('https://example.com/contato')).toBeNull();
    expect(normalizeOriginInput('https://example.com/contato/..')).toBeNull();
    expect(normalizeOriginInput('https://example.com/.')).toBeNull();
    expect(normalizeOriginInput('https://example.com\\')).toBeNull();
    expect(normalizeOriginInput('https://ex\nample.com')).toBeNull();
    expect(normalizeOriginInput('https://ex\tample.com')).toBeNull();
    expect(normalizeOriginInput('https://example.com/?a=1')).toBeNull();
    expect(normalizeOriginInput('https://example.com/?')).toBeNull();
    expect(normalizeOriginInput('https://example.com/#top')).toBeNull();
    expect(normalizeOriginInput('https://example.com/#')).toBeNull();
    expect(normalizeOriginInput('https://user:pass@example.com')).toBeNull();
  });
});
