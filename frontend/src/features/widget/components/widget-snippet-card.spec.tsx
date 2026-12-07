import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WidgetSnippetCard } from './widget-snippet-card';

describe('WidgetSnippetCard', () => {
  const originalClipboard = navigator.clipboard;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    });
  });

  it('renders read-only publicKey and exact embed script snippet', () => {
    render(
      <WidgetSnippetCard
        publicKey="pub_123456"
        appUrl="https://app.example.com/"
      />,
    );

    const publicKeyInput = screen.getByLabelText('Chave pública');
    expect(publicKeyInput).toHaveValue('pub_123456');
    expect(publicKeyInput).toHaveAttribute('readonly');

    const expectedSnippet =
      '<script src="https://app.example.com/widget.js" data-tenant-key="pub_123456" async></script>';
    const codeElement = screen.getByText(expectedSnippet);
    expect(codeElement).toBeInTheDocument();
    expect(codeElement.closest('pre')).toHaveClass('overflow-x-auto');
  });

  it('copies exact snippet to clipboard and shows Copiado! for 2 seconds', async () => {
    vi.useFakeTimers();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <WidgetSnippetCard
        publicKey="pub_abc"
        appUrl="https://app.example.com"
      />,
    );

    const button = screen.getByRole('button', { name: 'Copiar código' });

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(writeTextMock).toHaveBeenCalledWith(
      '<script src="https://app.example.com/widget.js" data-tenant-key="pub_abc" async></script>',
    );
    expect(
      screen.getByRole('button', { name: 'Copiado!' }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(
      screen.getByRole('button', { name: 'Copiado!' }),
    ).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(
      screen.getByRole('button', { name: 'Copiar código' }),
    ).toBeInTheDocument();
  });

  it('shows error message when clipboard copy fails', async () => {
    const writeTextMock = vi
      .fn()
      .mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    render(
      <WidgetSnippetCard
        publicKey="pub_fail"
        appUrl="https://app.example.com"
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar código' }));
      await Promise.resolve();
    });

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível copiar o código.');
    expect(
      screen.queryByRole('button', { name: 'Copiado!' }),
    ).not.toBeInTheDocument();
  });

  it('shows error message when clipboard API is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    render(
      <WidgetSnippetCard
        publicKey="pub_nocb"
        appUrl="https://app.example.com"
      />,
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar código' }));
      await Promise.resolve();
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível copiar o código.',
    );
    expect(
      screen.queryByRole('button', { name: 'Copiado!' }),
    ).not.toBeInTheDocument();
  });
});
