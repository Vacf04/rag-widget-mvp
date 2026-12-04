'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, FileText, Loader2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { uploadDocumentsAction } from '@/features/documents/actions/upload-documents-action';
import { documentFilesSchema } from '@/features/documents/schemas/document-files-schema';

const uploadFormSchema = z.object({
  files: documentFilesSchema,
});

type UploadFormValues = z.infer<typeof uploadFormSchema>;

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
}

export function DocumentUploadForm() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadFormSchema),
    mode: 'onTouched',
    defaultValues: {
      files: [],
    },
  });

  const selectedFiles = useWatch({ control, name: 'files' }) ?? [];

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setFeedback(null);
    const files = Array.from(event.target.files ?? []);
    setValue('files', files, { shouldValidate: true, shouldTouch: true });
  };

  const onSubmit = async (values: UploadFormValues) => {
    setFeedback(null);
    const formData = new FormData();
    for (const file of values.files) {
      formData.append('files', file);
    }

    const result = await uploadDocumentsAction(formData);

    if (!result.success) {
      const fallback =
        typeof result.error === 'string'
          ? result.error
          : 'Não foi possível enviar os documentos.';
      setFeedback({ type: 'error', message: result.message || fallback });
      return;
    }

    reset({ files: [] });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    setFeedback({
      type: 'success',
      message: result.message || 'Documentos enviados para processamento.',
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Enviar documentos</CardTitle>
        <CardDescription>
          Envie de 1 a 5 arquivos nos formatos PDF, TXT ou MD (até 10 MB cada)
          para alimentar a base de conhecimento do widget.
        </CardDescription>
      </CardHeader>

      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="space-y-4">
          {feedback ? (
            feedback.type === 'success' ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/10 p-3 text-sm text-foreground"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
                <span>{feedback.message}</span>
              </div>
            ) : (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{feedback.message}</span>
              </div>
            )
          ) : null}

          <div className="space-y-2">
            <Label htmlFor="document-files">Arquivos</Label>
            <Input
              ref={fileInputRef}
              id="document-files"
              type="file"
              multiple
              accept=".pdf,.txt,.md"
              disabled={isSubmitting}
              aria-invalid={Boolean(errors.files)}
              onChange={handleFileChange}
            />
            {errors.files?.message ? (
              <p className="text-sm text-destructive">{errors.files.message}</p>
            ) : null}
          </div>

          {selectedFiles.length > 0 ? (
            <ul className="space-y-1.5 rounded-md border border-border bg-muted/40 p-3 text-sm">
              {selectedFiles.map((file, index) => (
                <li
                  key={`${file.name}-${index}`}
                  className="flex items-center gap-2 text-foreground"
                >
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{file.name}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>

        <CardFooter className="justify-end">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Enviando...
              </>
            ) : (
              <>
                <Upload className="size-4" />
                Enviar
              </>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
