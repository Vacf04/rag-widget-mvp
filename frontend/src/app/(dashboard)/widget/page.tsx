import { AlertCircle } from 'lucide-react';
import { PageBreadcrumb } from '@/components/layout/page-breadcrumb';
import { Card, CardContent } from '@/components/ui/card';
import { AllowedOriginsSection } from '@/features/widget/components/allowed-origins-section';
import { WidgetPreviewCard } from '@/features/widget/components/widget-preview-card';
import { WidgetSnippetCard } from '@/features/widget/components/widget-snippet-card';
import { getWidgetConfig } from '@/features/widget/services/get-widget-config';
import { env } from '@/lib/env';

export default async function WidgetPage() {
  const response = await getWidgetConfig();

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <PageBreadcrumb
          items={[{ label: 'Painel', href: '/' }, { label: 'Widget' }]}
        />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Widget
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure o script de instalação e os domínios autorizados a
            carregar o chat.
          </p>
        </div>
      </div>

      {!response.success || !response.data ? (
        <Card className="border-destructive/30">
          <CardContent className="pt-6">
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>
                {response.message ||
                  'Não foi possível carregar as configurações do widget.'}
              </span>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="min-w-0 space-y-6 lg:col-span-2">
            <WidgetSnippetCard
              publicKey={response.data.publicKey}
              appUrl={env.NEXT_PUBLIC_APP_URL}
            />
            <AllowedOriginsSection
              initialOrigins={response.data.allowedOrigins}
            />
          </div>

          <div className="min-w-0">
            <WidgetPreviewCard />
          </div>
        </div>
      )}
    </div>
  );
}
