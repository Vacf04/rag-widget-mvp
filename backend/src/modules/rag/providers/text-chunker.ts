export function chunkText(text: string, size = 1000, overlap = 200): string[] {
  const normalized = text.replace(/\r\n/g, '\n');
  if (normalized.trim().length === 0) {
    return [];
  }

  const step = size - overlap;
  const chunks: string[] = [];

  for (let start = 0; start < normalized.length; start += step) {
    const slice = normalized.slice(start, start + size).trim();
    if (slice.length > 0) {
      chunks.push(slice);
    }
    if (start + size >= normalized.length) {
      break;
    }
  }

  return chunks;
}
