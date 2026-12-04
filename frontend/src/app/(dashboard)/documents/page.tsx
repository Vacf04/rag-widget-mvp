import { AlertCircle } from 'lucide-react';
import { PageBreadcrumb } from '@/components/layout/page-breadcrumb';
import { Card, CardContent } from '@/components/ui/card';
import { DocumentList } from '@/features/documents/components/document-list';
import { DocumentUploadForm } from '@/features/documents/components/document-upload-form';
import { getDocuments } from '@/features/documents/services/get-documents';

export default async function DocumentsPage() {
  const response = await getDocuments();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <PageBreadcrumb
          items={[{ label: 'Painel', href: '/' }, { label: 'Documentos' }]}
        />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Documentos
          </h1>
          <p className="text-sm text-muted-foreground">
            Envie arquivos para alimentar a base de conhecimento do seu widget.
          </p>
        </div>
      </div>

      <DocumentUploadForm />

      {!response.success || !response.data ? (
        <Card className="border-destructive/30">
          <CardContent className="pt-6">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>Não foi possível carregar os documentos.</span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <DocumentList documents={response.data} />
      )}
    </div>
  );
}
