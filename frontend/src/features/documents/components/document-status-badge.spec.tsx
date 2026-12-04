import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { DocumentStatus } from '@/features/documents/types';
import { DocumentStatusBadge } from './document-status-badge';

describe('DocumentStatusBadge', () => {
  it('renders the expected label for each document status', () => {
    const cases: Array<{ status: DocumentStatus; label: string }> = [
      { status: 'PENDING', label: 'Pendente' },
      { status: 'PROCESSING', label: 'Processando' },
      { status: 'READY', label: 'Pronto' },
      { status: 'FAILED', label: 'Falhou' },
    ];

    for (const { status, label } of cases) {
      const { unmount } = render(<DocumentStatusBadge status={status} />);
      expect(screen.getByText(label)).toBeInTheDocument();
      unmount();
    }
  });
});
