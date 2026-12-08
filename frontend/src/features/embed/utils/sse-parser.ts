import type { EmbedSseEvent } from '@/features/embed/types';

function isValidSseEvent(value: unknown): value is EmbedSseEvent {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.type === 'delta') {
    return typeof candidate.text === 'string';
  }
  if (candidate.type === 'done') {
    return (
      typeof candidate.conversationId === 'string' &&
      typeof candidate.messageId === 'string' &&
      typeof candidate.content === 'string'
    );
  }
  if (candidate.type === 'error') {
    return typeof candidate.message === 'string';
  }

  return false;
}

function parseFrame(rawFrame: string): EmbedSseEvent | null {
  const dataLines: string[] = [];

  for (const line of rawFrame.split('\n')) {
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
    }
  }

  if (dataLines.length === 0) {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(dataLines.join('\n'));
    return isValidSseEvent(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function parseSseStream(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: EmbedSseEvent) => void,
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer = (buffer + decoder.decode(value, { stream: true })).replace(
        /\r\n/g,
        '\n',
      );

      let separatorIndex = buffer.indexOf('\n\n');
      while (separatorIndex !== -1) {
        const rawFrame = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);

        const event = parseFrame(rawFrame);
        if (event) {
          onEvent(event);
        }

        separatorIndex = buffer.indexOf('\n\n');
      }
    }

    buffer += decoder.decode().replace(/\r\n/g, '\n');
    const trailing = buffer.trim();
    if (trailing.length > 0) {
      const event = parseFrame(trailing);
      if (event) {
        onEvent(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
