'use client';

import { FileText } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { DeleteDocumentDialog } from '@/features/documents/components/delete-document-dialog';
import { DocumentStatusBadge } from '@/features/documents/components/document-status-badge';
import { ReprocessDocumentButton } from '@/features/documents/components/reprocess-document-button';
import type { KnowledgeDocument } from '@/features/documents/types';
import {
  formatDocumentDate,
  hasPendingDocuments,
} from '@/features/documents/utils/document-status';

const POLLING_INTERVAL_MS = 10_000;

interface DocumentListProps {
  documents: KnowledgeDocument[];
}

export function DocumentList({ documents }: DocumentListProps) {
  const router = useRouter();
  const shouldPoll = hasPendingDocuments(documents);

  useEffect(() => {
    if (!shouldPoll) {
      return;
    }

    const intervalId = setInterval(() => {
      router.refresh();
    }, POLLING_INTERVAL_MS);

    return () => {
      clearInterval(intervalId);
    };
  }, [router, shouldPoll]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-xl">Documentos enviados</CardTitle>
        <CardDescription>
          Acompanhe o status de processamento da sua base de conhecimento.
        </CardDescription>
      </CardHeader>

      <CardContent>
        {documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border py-10 text-center">
            <FileText className="size-8 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Nenhum documento enviado ainda.
            </p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Arquivo</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Enviado em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {documents.map((doc) => (
                <TableRow key={doc.id}>
                  <TableCell>
                    <div className="space-y-1">
                      <p className="font-medium text-foreground">
                        {doc.filename}
                      </p>
                      {doc.status === 'FAILED' && doc.errorMessage ? (
                        <p className="text-xs text-destructive">
                          {doc.errorMessage}
                        </p>
                      ) : null}
                    </div>
                  </TableCell>

                  <TableCell>
                    <DocumentStatusBadge status={doc.status} />
                  </TableCell>

                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <time dateTime={doc.createdAt} suppressHydrationWarning>
                      {formatDocumentDate(doc.createdAt)}
                    </time>
                  </TableCell>

                  <TableCell className="text-right">
                    <div className="flex items-start justify-end gap-2">
                      {doc.status === 'FAILED' ? (
                        <ReprocessDocumentButton documentId={doc.id} />
                      ) : null}
                      <DeleteDocumentDialog
                        documentId={doc.id}
                        filename={doc.filename}
                      />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
