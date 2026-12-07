import {
  INVALID_ORIGIN_MESSAGE,
  MAX_ALLOWED_ORIGINS,
  MAX_ORIGIN_LENGTH,
  normalizeAllowedOrigin,
} from './origin-validator.js';

describe('normalizeAllowedOrigin', () => {
  it('exports expected validation constants', () => {
    expect(MAX_ALLOWED_ORIGINS).toBe(20);
    expect(MAX_ORIGIN_LENGTH).toBe(255);
    expect(INVALID_ORIGIN_MESSAGE).toBe(
      'Informe uma origem válida (ex: https://seusite.com).',
    );
  });

  it('trims whitespace, lowercases scheme/host, strips trailing slash and default ports', () => {
    expect(normalizeAllowedOrigin('  HTTPS://App.Example.COM:443/  ')).toBe(
      'https://app.example.com',
    );
    expect(normalizeAllowedOrigin('HTTP://Exemplo.COM:80/')).toBe(
      'http://exemplo.com',
    );
    expect(normalizeAllowedOrigin('https://meusite.com')).toBe(
      'https://meusite.com',
    );
  });

  it('preserves explicit non-default ports on http and https origins', () => {
    expect(normalizeAllowedOrigin('http://localhost:3000/')).toBe(
      'http://localhost:3000',
    );
    expect(normalizeAllowedOrigin('https://app.example.com:8443')).toBe(
      'https://app.example.com:8443',
    );
  });

  it('returns null for empty, whitespace-only, or strings longer than 255 characters', () => {
    expect(normalizeAllowedOrigin('')).toBeNull();
    expect(normalizeAllowedOrigin('   ')).toBeNull();
    const oversized = `https://${'a'.repeat(250)}.com`;
    expect(oversized.length).toBeGreaterThan(MAX_ORIGIN_LENGTH);
    expect(normalizeAllowedOrigin(oversized)).toBeNull();
  });

  it('returns null for non-http(s) schemes or malformed URLs', () => {
    expect(normalizeAllowedOrigin('ftp://example.com')).toBeNull();
    expect(normalizeAllowedOrigin('javascript:alert(1)')).toBeNull();
    expect(normalizeAllowedOrigin('file:///etc/passwd')).toBeNull();
    expect(normalizeAllowedOrigin('example.com')).toBeNull();
    expect(normalizeAllowedOrigin('not a url')).toBeNull();
  });

  it('returns null for wildcard domains', () => {
    expect(normalizeAllowedOrigin('https://*.example.com')).toBeNull();
    expect(normalizeAllowedOrigin('https://*')).toBeNull();
  });

  it('returns null for URLs with paths other than root slash', () => {
    expect(normalizeAllowedOrigin('https://example.com/contato')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com/blog/')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com//')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com/contato/..')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com/.')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com\\')).toBeNull();
    expect(normalizeAllowedOrigin('https://ex\nample.com')).toBeNull();
    expect(normalizeAllowedOrigin('https://ex\tample.com')).toBeNull();
  });

  it('returns null for URLs with query strings or fragments', () => {
    expect(normalizeAllowedOrigin('https://example.com?a=1')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com/?a=1')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com?')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com#top')).toBeNull();
    expect(normalizeAllowedOrigin('https://example.com/#')).toBeNull();
  });

  it('returns null for URLs with user credentials', () => {
    expect(normalizeAllowedOrigin('https://user:pass@example.com')).toBeNull();
    expect(normalizeAllowedOrigin('https://user@example.com')).toBeNull();
    expect(normalizeAllowedOrigin('https://@example.com')).toBeNull();
  });
});
