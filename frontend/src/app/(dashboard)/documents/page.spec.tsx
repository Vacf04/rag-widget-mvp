import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentsPage from './page';

const { getDocumentsMock } = vi.hoisted(() => ({
  getDocumentsMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

vi.mock('@/features/documents/services/get-documents', () => ({
  getDocuments: getDocumentsMock,
}));

vi.mock('@/features/documents/actions/upload-documents-action', () => ({
  uploadDocumentsAction: vi.fn(),
}));

vi.mock('@/features/documents/actions/delete-document-action', () => ({
  deleteDocumentAction: vi.fn(),
}));

vi.mock('@/features/documents/actions/reprocess-document-action', () => ({
  reprocessDocumentAction: vi.fn(),
}));

describe('DocumentsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the load error instead of the list', async () => {
    getDocumentsMock.mockResolvedValue({
      success: false,
      status: 500,
      message: 'Erro interno.',
      error: 'Erro interno.',
      data: null,
    });

    const element = await DocumentsPage();
    render(element);

    expect(
      screen.getByText('Não foi possível carregar os documentos.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Nenhum documento enviado ainda.'),
    ).not.toBeInTheDocument();
  });

  it('renders the document list when loading succeeds', async () => {
    getDocumentsMock.mockResolvedValue({
      success: true,
      status: 200,
      message: 'OK',
      error: null,
      data: [
        {
          id: 'doc-1',
          filename: 'catalogo.pdf',
          status: 'READY',
          errorMessage: null,
          createdAt: '2026-12-04T15:30:00.000Z',
        },
      ],
    });

    const element = await DocumentsPage();
    render(element);

    expect(screen.getByText('catalogo.pdf')).toBeInTheDocument();
    expect(screen.getByText('Pronto')).toBeInTheDocument();
    expect(
      screen.queryByText('Não foi possível carregar os documentos.'),
    ).not.toBeInTheDocument();
  });
});
