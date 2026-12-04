import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionResponse } from '@/types/api';
import type { KnowledgeDocument } from '@/features/documents/types';
import { DocumentUploadForm } from './document-upload-form';

const { uploadDocumentsActionMock } = vi.hoisted(() => ({
  uploadDocumentsActionMock: vi.fn(),
}));

vi.mock('@/features/documents/actions/upload-documents-action', () => ({
  uploadDocumentsAction: uploadDocumentsActionMock,
}));

function createFile(name: string, size = 100, type = 'text/plain'): File {
  const content = new Uint8Array(size);
  return new File([content], name, { type });
}

describe('DocumentUploadForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the validation message and does not submit invalid files', async () => {
    render(<DocumentUploadForm />);

    const input = screen.getByLabelText(/arquivos/i) as HTMLInputElement;

    // 1. Unsupported extension (.docx)
    const docx = createFile('contrato.docx', 50);
    fireEvent.change(input, { target: { files: [docx] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText(
        'Tipo de arquivo não suportado. Envie PDF, TXT ou MD.',
      ),
    ).toBeInTheDocument();
    expect(uploadDocumentsActionMock).not.toHaveBeenCalled();

    // 2. File over 10 MB
    const bigFile = createFile('grande.txt', 10 * 1024 * 1024 + 1);
    fireEvent.change(input, { target: { files: [bigFile] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText('Arquivo maior que 10 MB.'),
    ).toBeInTheDocument();
    expect(uploadDocumentsActionMock).not.toHaveBeenCalled();

    // 3. More than 5 files
    const sixFiles = Array.from({ length: 6 }, (_, i) =>
      createFile(`doc-${i}.txt`),
    );
    fireEvent.change(input, { target: { files: sixFiles } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(
      await screen.findByText('Envie no máximo 5 arquivos por vez.'),
    ).toBeInTheDocument();
    expect(uploadDocumentsActionMock).not.toHaveBeenCalled();
  });

  it('disables the button with Enviando... while uploading', async () => {
    let resolveUpload!: (value: ActionResponse<KnowledgeDocument[]>) => void;
    uploadDocumentsActionMock.mockImplementation(
      () =>
        new Promise<ActionResponse<KnowledgeDocument[]>>((resolve) => {
          resolveUpload = resolve;
        }),
    );

    render(<DocumentUploadForm />);

    const input = screen.getByLabelText(/arquivos/i) as HTMLInputElement;
    fireEvent.change(input, { target: { files: [createFile('faq.txt')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    const submitButton = await screen.findByRole('button', {
      name: /Enviando\.\.\./,
    });
    expect(submitButton).toBeDisabled();

    resolveUpload({
      success: true,
      message: 'Documentos enviados para processamento.',
      error: null,
      data: [],
    });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Enviar' })).toBeEnabled();
    });
  });

  it('clears the selection and shows the success message after upload', async () => {
    uploadDocumentsActionMock.mockResolvedValue({
      success: true,
      message: 'Documentos enviados para processamento.',
      error: null,
      data: [
        {
          id: 'doc-1',
          filename: 'manual.pdf',
          status: 'PENDING',
          errorMessage: null,
          createdAt: '2026-12-04T12:00:00.000Z',
        },
      ],
    });

    render(<DocumentUploadForm />);

    const input = screen.getByLabelText(/arquivos/i) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [createFile('manual.pdf', 100, 'application/pdf')] },
    });

    expect(screen.getByText('manual.pdf')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Documentos enviados para processamento.');
    expect(screen.queryByText('manual.pdf')).not.toBeInTheDocument();
    expect(input.value).toBe('');
    expect(uploadDocumentsActionMock).toHaveBeenCalledTimes(1);
    const sentFormData = uploadDocumentsActionMock.mock.calls[0][0] as FormData;
    expect(sentFormData.getAll('files')).toHaveLength(1);
  });

  it('shows the backend error and keeps the selected files', async () => {
    uploadDocumentsActionMock.mockResolvedValue({
      success: false,
      message: 'Erro ao salvar arquivos no servidor.',
      error: 'Erro ao salvar arquivos no servidor.',
      data: null,
    });

    render(<DocumentUploadForm />);

    const input = screen.getByLabelText(/arquivos/i) as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [createFile('guia.md', 100, 'text/markdown')] },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Erro ao salvar arquivos no servidor.');
    expect(screen.getByText('guia.md')).toBeInTheDocument();
  });
});
