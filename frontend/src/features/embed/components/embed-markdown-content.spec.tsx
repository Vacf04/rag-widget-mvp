import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EmbedMarkdownContent } from '@/features/embed/components/embed-markdown-content';

describe('EmbedMarkdownContent', () => {
  it('renders bold, italic, and inline code without raw markdown symbols', () => {
    render(
      <EmbedMarkdownContent content="O **Plano Escala** inclui *suporte prioritário* e acesso via `API REST`." />,
    );

    const strong = screen.getByText('Plano Escala');
    expect(strong.tagName).toBe('STRONG');
    expect(screen.getByText('suporte prioritário').tagName).toBe('EM');
    expect(screen.getByText('API REST').tagName).toBe('CODE');
    expect(screen.queryByText(/\*\*/)).not.toBeInTheDocument();
  });

  it('renders unordered lists with nested sub-items and paragraphs', () => {
    const markdown = [
      'Os planos da NuvemFluxo são:',
      '',
      '- **Plano Essencial:** R$ 49,90/mês.',
      '- **Plano Crescimento:**',
      '  - Mensal: R$ 119,90/mês.',
      '  - Anual: R$ 1.150,00/ano.',
      '',
      'Todos têm 14 dias grátis.',
    ].join('\n');

    render(<EmbedMarkdownContent content={markdown} />);

    expect(
      screen.getByText('Os planos da NuvemFluxo são:'),
    ).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent('Plano Essencial: R$ 49,90/mês.');
    expect(items[2]).toHaveTextContent('Mensal: R$ 119,90/mês.');
    expect(screen.getByText('Todos têm 14 dias grátis.')).toBeInTheDocument();
  });

  it('renders ordered lists cleanly', () => {
    render(
      <EmbedMarkdownContent
        content={'1. **Cartão:** até 12x\n2. **PIX:** imediato'}
      />,
    );

    const list = screen.getByRole('list');
    expect(list.tagName).toBe('OL');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('handles unclosed bold markers safely during live streaming', () => {
    render(<EmbedMarkdownContent content="Temos o **Plano Esc" />);

    expect(screen.getByText('Temos o **Plano Esc')).toBeInTheDocument();
  });
});
