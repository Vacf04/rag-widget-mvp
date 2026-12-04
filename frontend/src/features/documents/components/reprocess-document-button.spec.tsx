import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReprocessDocumentButton } from './reprocess-document-button';

const { reprocessDocumentActionMock } = vi.hoisted(() => ({
  reprocessDocumentActionMock: vi.fn(),
}));

vi.mock('@/features/documents/actions/reprocess-document-action', () => ({
  reprocessDocumentAction: reprocessDocumentActionMock,
}));

describe('ReprocessDocumentButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('calls the reprocess action with the document id', async () => {
    reprocessDocumentActionMock.mockResolvedValue({
      success: true,
      message: 'Documento enviado para reprocessamento.',
      error: null,
      data: {
        id: 'doc-42',
        filename: 'manual.pdf',
        status: 'PENDING',
        errorMessage: null,
        createdAt: '2026-12-04T12:00:00.000Z',
      },
    });

    render(<ReprocessDocumentButton documentId="doc-42" />);

    fireEvent.click(screen.getByRole('button', { name: 'Reprocessar' }));

    await waitFor(() => {
      expect(reprocessDocumentActionMock).toHaveBeenCalledWith('doc-42');
    });
  });

  it('shows the backend error message when reprocessing fails', async () => {
    reprocessDocumentActionMock.mockResolvedValue({
      success: false,
      message: 'Somente documentos com falha podem ser reprocessados.',
      error: 'Somente documentos com falha podem ser reprocessados.',
      data: null,
    });

    render(<ReprocessDocumentButton documentId="doc-42" />);

    fireEvent.click(screen.getByRole('button', { name: 'Reprocessar' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Somente documentos com falha podem ser reprocessados.',
    );
  });
});
