const VISITOR_STORAGE_PREFIX = 'rag_widget_visitor_';
const memoryVisitorIds = new Map<string, string>();

function generateVisitorId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }

  return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export function getOrCreateVisitorId(publicKey: string): string {
  const storageKey = `${VISITOR_STORAGE_PREFIX}${publicKey}`;

  try {
    const existing = window.localStorage.getItem(storageKey);
    if (existing && existing.trim().length > 0) {
      return existing.trim();
    }

    const generated = generateVisitorId();
    window.localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    const cached = memoryVisitorIds.get(storageKey);
    if (cached) {
      return cached;
    }

    const generated = generateVisitorId();
    memoryVisitorIds.set(storageKey, generated);
    return generated;
  }
}

export function clearInMemoryVisitorIds(): void {
  memoryVisitorIds.clear();
}
