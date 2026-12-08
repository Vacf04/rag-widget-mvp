import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearInMemoryVisitorIds,
  getOrCreateVisitorId,
} from '@/features/embed/utils/visitor-id';

describe('visitorId utility', () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearInMemoryVisitorIds();
    vi.restoreAllMocks();
  });

  it('generates and persists a visitorId in localStorage scoped by publicKey', () => {
    const visitorId = getOrCreateVisitorId('pk_tenant_a');

    expect(visitorId.length).toBeGreaterThan(0);
    expect(visitorId.length).toBeLessThanOrEqual(128);
    expect(window.localStorage.getItem('rag_widget_visitor_pk_tenant_a')).toBe(
      visitorId,
    );
  });

  it('reuses the existing visitorId from localStorage on subsequent calls', () => {
    window.localStorage.setItem(
      'rag_widget_visitor_pk_tenant_a',
      'existing-visitor-123',
    );

    const first = getOrCreateVisitorId('pk_tenant_a');
    const second = getOrCreateVisitorId('pk_tenant_a');

    expect(first).toBe('existing-visitor-123');
    expect(second).toBe('existing-visitor-123');
  });

  it('keeps visitorIds isolated across different publicKeys', () => {
    const idA = getOrCreateVisitorId('pk_tenant_a');
    const idB = getOrCreateVisitorId('pk_tenant_b');

    expect(idA).not.toBe(idB);
    expect(window.localStorage.getItem('rag_widget_visitor_pk_tenant_a')).toBe(
      idA,
    );
    expect(window.localStorage.getItem('rag_widget_visitor_pk_tenant_b')).toBe(
      idB,
    );
  });

  it('falls back to in-memory id when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked by privacy settings', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked by privacy settings', 'SecurityError');
    });

    const first = getOrCreateVisitorId('pk_blocked');
    const second = getOrCreateVisitorId('pk_blocked');

    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(128);
    expect(second).toBe(first);
  });
});
