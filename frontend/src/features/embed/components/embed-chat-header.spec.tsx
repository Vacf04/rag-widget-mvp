import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmbedChatHeader } from '@/features/embed/components/embed-chat-header';

describe('EmbedChatHeader', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders tenant name and subtitle with primary styling', () => {
    const { container } = render(<EmbedChatHeader tenantName="Acme Suporte" />);

    expect(screen.getByText('Acme Suporte')).toBeInTheDocument();
    expect(
      screen.getByText('Respostas baseadas nos seus documentos'),
    ).toBeInTheDocument();

    const header = container.querySelector('header');
    expect(header).toHaveClass('bg-primary', 'text-primary-foreground');
  });

  it('posts rag-widget:close message to parent on close click', () => {
    const postMessageSpy = vi
      .spyOn(window.parent, 'postMessage')
      .mockImplementation(() => undefined);

    render(<EmbedChatHeader tenantName="Acme Suporte" />);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar chat' }));

    expect(postMessageSpy).toHaveBeenCalledTimes(1);
    expect(postMessageSpy).toHaveBeenCalledWith(
      { type: 'rag-widget:close' },
      '*',
    );
  });
});
