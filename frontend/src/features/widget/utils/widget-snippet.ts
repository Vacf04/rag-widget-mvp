export const MAX_ALLOWED_ORIGINS = 20;
export const MAX_ORIGIN_LENGTH = 255;
export const INVALID_ORIGIN_MESSAGE =
  'Informe uma origem válida (ex: https://seusite.com).';

export function buildWidgetSnippet(appUrl: string, publicKey: string): string {
  const normalizedBaseUrl = appUrl.trim().replace(/\/+$/, '');
  return `<script src="${normalizedBaseUrl}/widget.js" data-tenant-key="${publicKey}" async></script>`;
}

const ORIGIN_STRUCTURE_REGEX = /^https?:\/\/[^/?#\\]+(\/)?$/i;

function hasControlOrWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function normalizeOriginInput(raw: string): string | null {
  if (typeof raw !== 'string') {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_ORIGIN_LENGTH) {
    return null;
  }

  if (
    hasControlOrWhitespace(trimmed) ||
    !ORIGIN_STRUCTURE_REGEX.test(trimmed) ||
    trimmed.includes('*') ||
    trimmed.includes('@')
  ) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }

  if (
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    return null;
  }

  if (parsed.pathname !== '' && parsed.pathname !== '/') {
    return null;
  }

  if (!parsed.hostname || parsed.hostname.includes('*')) {
    return null;
  }

  if (parsed.origin === 'null' || parsed.origin.length > MAX_ORIGIN_LENGTH) {
    return null;
  }

  return parsed.origin;
}
