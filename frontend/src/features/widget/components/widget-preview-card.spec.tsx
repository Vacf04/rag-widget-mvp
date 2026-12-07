import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WidgetPreviewCard } from './widget-preview-card';

describe('WidgetPreviewCard', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch');

  beforeEach(() => {
    fetchSpy.mockClear();
  });

  afterEach(() => {
    fetchSpy.mockClear();
  });

  it('renders static preview with badge and toggles chat window with zero network calls', () => {
    render(<WidgetPreviewCard />);

    expect(screen.getByText('Pré-visualização')).toBeInTheDocument();
    expect(
      screen.getByText(/Olá! Como posso ajudar você hoje\?/i),
    ).toBeInTheDocument();

    const launcher = screen.getByRole('button', { name: 'Ajuda' });
    expect(launcher).toHaveClass('bg-primary', 'text-primary-foreground');

    fireEvent.click(launcher);
    expect(
      screen.queryByText(/Olá! Como posso ajudar você hoje\?/i),
    ).not.toBeInTheDocument();

    fireEvent.click(launcher);
    expect(
      screen.getByText(/Olá! Como posso ajudar você hoje\?/i),
    ).toBeInTheDocument();

    const closeButton = screen.getByRole('button', {
      name: 'Fechar pré-visualização',
    });
    fireEvent.click(closeButton);
    expect(
      screen.queryByText(/Olá! Como posso ajudar você hoje\?/i),
    ).not.toBeInTheDocument();

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('styles launcher button with primary semantic tokens and displays sample messages', () => {
    render(<WidgetPreviewCard />);

    const launcher = screen.getByRole('button', { name: 'Ajuda' });
    expect(launcher).toHaveClass('bg-primary', 'text-primary-foreground');
    expect(
      screen.getByText('Qual o prazo de entrega para São Paulo?'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'O prazo médio para São Paulo é de 2 a 4 dias úteis após a confirmação do pagamento.',
      ),
    ).toBeInTheDocument();
  });

  it('closes chat window via header close button without network calls', () => {
    render(<WidgetPreviewCard />);

    const closeButton = screen.getByRole('button', {
      name: 'Fechar pré-visualização',
    });
    fireEvent.click(closeButton);

    expect(
      screen.queryByText(/Olá! Como posso ajudar você hoje\?/i),
    ).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
