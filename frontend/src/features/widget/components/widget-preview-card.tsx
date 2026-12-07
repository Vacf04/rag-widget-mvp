'use client';

import { MessageCircle, Send, X } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export function WidgetPreviewCard() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageCircle className="size-5 text-primary" />
            <CardTitle>Aparência no seu site</CardTitle>
          </div>
          <Badge variant="default">Pré-visualização</Badge>
        </div>
        <CardDescription>
          Demonstração estática de como o botão flutuante e a janela de chat
          aparecem para os visitantes.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <div className="flex min-h-96 flex-col items-end justify-end gap-4 rounded-lg border border-border bg-muted/40 p-4">
          {isOpen ? (
            <div className="w-full max-w-xs overflow-hidden rounded-xl border border-border bg-card shadow-md">
              <div className="flex items-center justify-between bg-primary px-4 py-3 text-primary-foreground">
                <div>
                  <p className="text-sm font-semibold">Atendimento</p>
                  <p className="text-xs opacity-90">
                    Respostas baseadas nos seus documentos
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Fechar pré-visualização"
                  className="size-8 text-primary-foreground hover:bg-primary-foreground/15 hover:text-primary-foreground"
                  onClick={() => setIsOpen(false)}
                >
                  <X className="size-4" />
                </Button>
              </div>

              <div className="space-y-3 p-4 text-xs">
                <div className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-foreground">
                  Olá! Como posso ajudar você hoje?
                </div>

                <div className="ml-auto max-w-[85%] rounded-lg bg-primary px-3 py-2 text-primary-foreground">
                  Qual o prazo de entrega para São Paulo?
                </div>

                <div className="max-w-[85%] rounded-lg bg-muted px-3 py-2 text-foreground">
                  O prazo médio para São Paulo é de 2 a 4 dias úteis após a
                  confirmação do pagamento.
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-border bg-card px-3 py-2">
                <span className="flex-1 truncate text-xs text-muted-foreground">
                  Digite sua dúvida...
                </span>
                <span
                  aria-hidden="true"
                  className="inline-flex size-7 items-center justify-center rounded-md bg-primary/15 text-primary"
                >
                  <Send className="size-3.5" />
                </span>
              </div>
            </div>
          ) : null}

          <Button
            type="button"
            aria-expanded={isOpen}
            className="rounded-full bg-primary text-primary-foreground shadow-md hover:bg-primary/90"
            onClick={() => setIsOpen((prev) => !prev)}
          >
            <MessageCircle className="size-4" />
            Ajuda
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
