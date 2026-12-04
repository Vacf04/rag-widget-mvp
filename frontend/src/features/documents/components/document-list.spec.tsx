import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeDocument } from '@/features/documents/types';
import { formatDocumentDate } from '@/features/documents/utils/document-status';
import { DocumentList } from './document-list';

const { refreshMock } = vi.hoisted(() => ({
  refreshMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: refreshMock,
  }),
}));

vi.mock('@/features/documents/actions/delete-document-action', () => ({
  deleteDocumentAction: vi.fn(),
}));

vi.mock('@/features/documents/actions/reprocess-document-action', () => ({
  reprocessDocumentAction: vi.fn(),
}));

function makeDoc(overrides: Partial<KnowledgeDocument>): KnowledgeDocument {
  return {
    id: 'doc-1',
    filename: 'manual.pdf',
    status: 'READY',
    errorMessage: null,
    createdAt: '2026-12-04T15:30:00.000Z',
    ...overrides,
  };
}

describe('DocumentList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows file name, status label and formatted date per row', () => {
    const docs: KnowledgeDocument[] = [
      makeDoc({
        id: 'doc-1',
        filename: 'guia.pdf',
        status: 'READY',
        createdAt: '2026-12-04T15:30:00.000Z',
      }),
      makeDoc({
        id: 'doc-2',
        filename: 'faq.txt',
        status: 'PROCESSING',
        createdAt: '2026-12-04T16:45:00.000Z',
      }),
    ];

    render(<DocumentList documents={docs} />);

    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);

    expect(within(rows[0]).getByText('guia.pdf')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Pronto')).toBeInTheDocument();
    expect(
      within(rows[0]).getByText(formatDocumentDate(docs[0].createdAt)),
    ).toBeInTheDocument();

    expect(within(rows[1]).getByText('faq.txt')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Processando')).toBeInTheDocument();
    expect(
      within(rows[1]).getByText(formatDocumentDate(docs[1].createdAt)),
    ).toBeInTheDocument();
  });

  it('shows the error message and Reprocessar only on FAILED rows', () => {
    const docs: KnowledgeDocument[] = [
      makeDoc({
        id: 'doc-ready',
        filename: 'pronto.txt',
        status: 'READY',
        errorMessage: null,
      }),
      makeDoc({
        id: 'doc-pending',
        filename: 'pendente.txt',
        status: 'PENDING',
        errorMessage: null,
      }),
      makeDoc({
        id: 'doc-processing',
        filename: 'processando.txt',
        status: 'PROCESSING',
        errorMessage: null,
      }),
      makeDoc({
        id: 'doc-failed',
        filename: 'vazio.pdf',
        status: 'FAILED',
        errorMessage: 'Nenhum texto encontrado no arquivo.',
      }),
    ];

    render(<DocumentList documents={docs} />);

    const rows = screen.getAllByRole('row').slice(1);

    expect(
      within(rows[0]).queryByRole('button', { name: 'Reprocessar' }),
    ).not.toBeInTheDocument();
    expect(
      within(rows[1]).queryByRole('button', { name: 'Reprocessar' }),
    ).not.toBeInTheDocument();
    expect(
      within(rows[2]).queryByRole('button', { name: 'Reprocessar' }),
    ).not.toBeInTheDocument();

    expect(
      within(rows[3]).getByText('Nenhum texto encontrado no arquivo.'),
    ).toBeInTheDocument();
    expect(
      within(rows[3]).getByRole('button', { name: 'Reprocessar' }),
    ).toBeInTheDocument();
  });

  it('shows the empty state', () => {
    render(<DocumentList documents={[]} />);

    expect(
      screen.getByText('Nenhum documento enviado ainda.'),
    ).toBeInTheDocument();
  });

  it('refreshes every 10 seconds while a document is pending', () => {
    vi.useFakeTimers();

    render(
      <DocumentList
        documents={[makeDoc({ id: 'doc-1', status: 'PENDING' })]}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(9_999);
    });
    expect(refreshMock).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(refreshMock).toHaveBeenCalledTimes(2);
  });

  it('does not refresh when no document is pending', () => {
    vi.useFakeTimers();

    render(
      <DocumentList
        documents={[
          makeDoc({ id: 'doc-1', status: 'READY' }),
          makeDoc({
            id: 'doc-2',
            status: 'FAILED',
            errorMessage: 'Falha ao processar o arquivo.',
          }),
        ]}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(30_000);
    });
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it('resumes refreshing when a document becomes pending', () => {
    vi.useFakeTimers();

    const { rerender } = render(
      <DocumentList
        documents={[
          makeDoc({
            id: 'doc-1',
            status: 'FAILED',
            errorMessage: 'Falha ao processar o arquivo.',
          }),
        ]}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(refreshMock).not.toHaveBeenCalled();

    rerender(
      <DocumentList
        documents={[
          makeDoc({
            id: 'doc-1',
            status: 'PENDING',
            errorMessage: null,
          }),
        ]}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(refreshMock).toHaveBeenCalledTimes(1);
  });
});
