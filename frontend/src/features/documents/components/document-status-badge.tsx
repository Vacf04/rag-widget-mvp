import { Badge, type BadgeProps } from '@/components/ui/badge';
import type { DocumentStatus } from '@/features/documents/types';
import { DOCUMENT_STATUS_LABELS } from '@/features/documents/utils/document-status';

const STATUS_VARIANTS: Record<DocumentStatus, BadgeProps['variant']> = {
  PENDING: 'secondary',
  PROCESSING: 'outline',
  READY: 'default',
  FAILED: 'destructive',
};

interface DocumentStatusBadgeProps {
  status: DocumentStatus;
}

export function DocumentStatusBadge({ status }: DocumentStatusBadgeProps) {
  return (
    <Badge variant={STATUS_VARIANTS[status]}>
      {DOCUMENT_STATUS_LABELS[status]}
    </Badge>
  );
}
