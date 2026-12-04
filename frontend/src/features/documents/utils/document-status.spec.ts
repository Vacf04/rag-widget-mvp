import { describe, expect, it } from 'vitest';
import {
  DOCUMENT_STATUS_LABELS,
  formatDocumentDate,
  hasPendingDocuments,
} from '@/features/documents/utils/document-status';

describe('document-status utils', () => {
  it('maps each DocumentStatus to its Portuguese label', () => {
    expect(DOCUMENT_STATUS_LABELS).toEqual({
      PENDING: 'Pendente',
      PROCESSING: 'Processando',
      READY: 'Pronto',
      FAILED: 'Falhou',
    });
  });

  it('returns true from hasPendingDocuments when any document is PENDING', () => {
    expect(
      hasPendingDocuments([{ status: 'READY' }, { status: 'PENDING' }]),
    ).toBe(true);
  });

  it('returns true from hasPendingDocuments when any document is PROCESSING', () => {
    expect(
      hasPendingDocuments([{ status: 'FAILED' }, { status: 'PROCESSING' }]),
    ).toBe(true);
  });

  it('returns false from hasPendingDocuments for empty list or only READY/FAILED documents', () => {
    expect(hasPendingDocuments([])).toBe(false);
    expect(
      hasPendingDocuments([{ status: 'READY' }, { status: 'FAILED' }]),
    ).toBe(false);
  });

  it('formats an ISO date string as zero-padded dd/MM/yyyy HH:mm', () => {
    const localMorning = new Date(2026, 2, 5, 9, 4);
    expect(formatDocumentDate(localMorning.toISOString())).toBe(
      '05/03/2026 09:04',
    );

    const localEvening = new Date(2026, 11, 25, 18, 30);
    expect(formatDocumentDate(localEvening.toISOString())).toBe(
      '25/12/2026 18:30',
    );
  });
});
