function findSplitEnd(text: string, start: number, maxEnd: number): number {
  if (maxEnd >= text.length) {
    return text.length;
  }

  const minBreak = start + Math.floor((maxEnd - start) * 0.5);
  const windowText = text.slice(minBreak, maxEnd);

  for (const sep of ['\n\n', '\n', ' ']) {
    const idx = windowText.lastIndexOf(sep);
    if (idx !== -1) {
      return minBreak + idx + sep.length;
    }
  }

  return maxEnd;
}

function alignOverlapStart(
  text: string,
  candidateStart: number,
  end: number,
): number {
  if (
    candidateStart <= 0 ||
    candidateStart >= end ||
    /\s/.test(text[candidateStart - 1]) ||
    /\s/.test(text[candidateStart])
  ) {
    return candidateStart;
  }

  const nextSpace = text.slice(candidateStart, end).search(/\s/);
  if (nextSpace === -1) {
    return candidateStart;
  }

  return candidateStart + nextSpace + 1;
}

export function chunkText(text: string, size = 450, overlap = 80): string[] {
  const normalized = text.replace(/\r\n/g, '\n');
  if (normalized.trim().length === 0) {
    return [];
  }

  const chunks: string[] = [];
  let start = 0;

  while (start < normalized.length) {
    const maxEnd = Math.min(start + size, normalized.length);
    const end = findSplitEnd(normalized, start, maxEnd);
    const slice = normalized.slice(start, end).trim();

    if (slice.length > 0) {
      chunks.push(slice);
    }

    if (end >= normalized.length) {
      break;
    }

    const rawNext = Math.max(end - overlap, start + 1);
    start = alignOverlapStart(normalized, rawNext, end);
  }

  return chunks;
}
