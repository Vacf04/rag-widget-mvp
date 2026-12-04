import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeleteDocumentDialog } from './delete-document-dialog';

const { deleteDocumentActionMock } = vi.hoisted(() => ({
  deleteDocumentActionMock: vi.fn(),
}));

vi.mock('@/features/documents/actions/delete-document-action', () => ({
  deleteDocumentAction: deleteDocumentActionMock,
}));

describe('DeleteDocumentDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('opens the confirmation naming the file', async () => {
    render(
      <DeleteDocumentDialog documentId="doc-1" filename="politica-troca.pdf" />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Excluir documento?')).toBeInTheDocument();
    expect(within(dialog).getByText(/politica-troca\.pdf/)).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Cancelar' }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByRole('button', { name: 'Excluir' }),
    ).toBeInTheDocument();
  });

  it('deletes and closes on confirm', async () => {
    deleteDocumentActionMock.mockResolvedValue({
      success: true,
      message: 'Documento excluído com sucesso.',
      error: null,
      data: null,
    });

    render(<DeleteDocumentDialog documentId="doc-1" filename="faq.txt" />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    await waitFor(() => {
      expect(deleteDocumentActionMock).toHaveBeenCalledWith('doc-1');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('closes without deleting on cancel', async () => {
    render(<DeleteDocumentDialog documentId="doc-1" filename="faq.txt" />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(deleteDocumentActionMock).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and shows the error on failure', async () => {
    deleteDocumentActionMock.mockResolvedValue({
      success: false,
      message: 'Documento não encontrado.',
      error: 'Documento não encontrado.',
      data: null,
    });

    render(<DeleteDocumentDialog documentId="doc-1" filename="faq.txt" />);

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Documento não encontrado.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
