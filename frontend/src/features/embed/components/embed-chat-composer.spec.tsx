import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EmbedChatComposer } from '@/features/embed/components/embed-chat-composer';

describe('EmbedChatComposer', () => {
  it('disables submit button when input is empty or whitespace-only', () => {
    const onSend = vi.fn();
    render(<EmbedChatComposer onSend={onSend} />);

    const input = screen.getByLabelText('Mensagem');
    const button = screen.getByRole('button', { name: 'Enviar mensagem' });

    expect(button).toBeDisabled();

    fireEvent.change(input, { target: { value: '   ' } });
    expect(button).toBeDisabled();

    fireEvent.submit(input.closest('form')!);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('calls onSend with trimmed text and clears input on submit', () => {
    const onSend = vi.fn();
    render(<EmbedChatComposer onSend={onSend} />);

    const input = screen.getByLabelText('Mensagem');
    const button = screen.getByRole('button', { name: 'Enviar mensagem' });

    fireEvent.change(input, { target: { value: '  Qual o horário?  ' } });
    expect(button).toBeEnabled();

    fireEvent.click(button);

    expect(onSend).toHaveBeenCalledTimes(1);
    expect(onSend).toHaveBeenCalledWith('Qual o horário?');
    expect(input).toHaveValue('');
  });

  it('submits message when form is submitted via Enter key', () => {
    const onSend = vi.fn();
    render(<EmbedChatComposer onSend={onSend} />);

    const input = screen.getByLabelText('Mensagem');
    fireEvent.change(input, { target: { value: 'Olá' } });
    fireEvent.submit(input.closest('form')!);

    expect(onSend).toHaveBeenCalledWith('Olá');
    expect(input).toHaveValue('');
  });

  it('disables input and button and blocks submission when disabled is true', () => {
    const onSend = vi.fn();
    render(<EmbedChatComposer onSend={onSend} disabled={true} />);

    const input = screen.getByLabelText('Mensagem');
    const button = screen.getByRole('button', { name: 'Enviar mensagem' });

    expect(input).toBeDisabled();
    expect(button).toBeDisabled();
    expect(input).toHaveAttribute('maxLength', '2000');

    fireEvent.change(input, { target: { value: 'Teste' } });
    fireEvent.submit(input.closest('form')!);
    expect(onSend).not.toHaveBeenCalled();
  });
});
