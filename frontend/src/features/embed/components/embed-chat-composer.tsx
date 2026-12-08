'use client';

import { Send } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export interface EmbedChatComposerProps {
  onSend: (message: string) => void;
  disabled?: boolean;
}

export function EmbedChatComposer({
  onSend,
  disabled = false,
}: EmbedChatComposerProps) {
  const [value, setValue] = useState('');
  const trimmed = value.trim();
  const isSubmitDisabled = disabled || trimmed.length === 0;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || trimmed.length === 0) {
      return;
    }

    onSend(trimmed);
    setValue('');
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex shrink-0 items-center gap-2 border-t border-border bg-card px-3 py-2"
    >
      <Input
        type="text"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Digite sua dúvida..."
        aria-label="Mensagem"
        maxLength={2000}
        disabled={disabled}
        className="h-9 min-w-0 flex-1"
      />
      <Button
        type="submit"
        size="icon"
        aria-label="Enviar mensagem"
        disabled={isSubmitDisabled}
        className="size-9 shrink-0"
      >
        <Send className="size-4" />
      </Button>
    </form>
  );
}
