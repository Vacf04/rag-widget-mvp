'use client';

import { AlertCircle, Check, Code2, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { buildWidgetSnippet } from '@/features/widget/utils/widget-snippet';

const COPY_FEEDBACK_DURATION_MS = 2000;
const COPY_ERROR_MESSAGE = 'Não foi possível copiar o código.';

interface WidgetSnippetCardProps {
  publicKey: string;
  appUrl: string;
}

export function WidgetSnippetCard({
  publicKey,
  appUrl,
}: WidgetSnippetCardProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const snippet = buildWidgetSnippet(appUrl, publicKey);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    setCopyError(null);

    if (!navigator.clipboard?.writeText) {
      setCopied(false);
      setCopyError(COPY_ERROR_MESSAGE);
      return;
    }

    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);

      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }

      resetTimerRef.current = setTimeout(() => {
        setCopied(false);
        resetTimerRef.current = null;
      }, COPY_FEEDBACK_DURATION_MS);
    } catch {
      setCopied(false);
      setCopyError(COPY_ERROR_MESSAGE);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <Code2 className="size-5 text-primary" />
          <CardTitle>Código de instalação</CardTitle>
        </div>
        <CardDescription>
          Cole a tag abaixo antes do fechamento da tag &lt;/body&gt; do seu site
          para exibir o widget de atendimento.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="widget-public-key">Chave pública</Label>
          <Input
            id="widget-public-key"
            value={publicKey}
            readOnly
            className="font-mono text-xs"
          />
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label htmlFor="widget-embed-snippet">Snippet HTML</Label>
            <Button
              type="button"
              variant={copied ? 'secondary' : 'default'}
              size="sm"
              onClick={handleCopy}
            >
              {copied ? (
                <>
                  <Check className="size-4" />
                  Copiado!
                </>
              ) : (
                <>
                  <Copy className="size-4" />
                  Copiar código
                </>
              )}
            </Button>
          </div>

          <pre
            id="widget-embed-snippet"
            className="overflow-x-auto rounded-md border border-border bg-muted p-4 font-mono text-xs text-foreground"
          >
            <code>{snippet}</code>
          </pre>
        </div>

        {copyError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{copyError}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
