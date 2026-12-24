import { describeError } from "../../../app/connection";
import { EmptyState } from "../../../components/EmptyState";
import { Notice } from "../../../components/Notice";
import { PROVIDERS_LABELS as L } from "./labels";

export interface ProvidersNoticeProps {
  loading: boolean;
  online: boolean;
  offline: string;
  unsupported: boolean;
  error: Error | null;
  hasSettings: boolean;
  onRetry(): void;
}

/** Why there is nothing to edit, or why saving won't work right now. */
export function ProvidersNotice({ loading, online, offline, unsupported, error, hasSettings, onRetry }: ProvidersNoticeProps) {
  if (loading) return <EmptyState loading title={L.loading} />;
  if (unsupported) return <EmptyState icon="info" title={L.outdatedTitle} message={L.outdated} />;
  if (hasSettings) return online ? null : <Notice tone="warning" icon="offline" message={offline} />;
  if (!online) return <EmptyState icon="offline" title={L.offlineTitle} message={offline} />;
  return error ? <EmptyState icon="error" title={L.failedTitle} message={describeError(error)} actionLabel={L.retry} onAction={onRetry} /> : null;
}
