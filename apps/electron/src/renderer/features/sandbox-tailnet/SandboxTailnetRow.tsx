import { ButtonRow, PreferenceRow } from "../../components/PreferenceRows";
import type { SandboxTailnetView } from "./model";
import { SANDBOX_TAILNET_LABELS as L } from "./labels";

export interface SandboxTailnetRowProps {
  view: SandboxTailnetView;
  busy: boolean;
  error: string | null;
  onApprove(): void;
}

/** The sandbox's Tailscale login as one preference row, with Approve sandbox while it waits. */
export function SandboxTailnetRow({ view, busy, error, onApprove }: SandboxTailnetRowProps) {
  const subtitle = error ?? view.subtitle;
  if (!view.approve) return <PreferenceRow title={L.title} subtitle={subtitle} />;
  return <ButtonRow title={L.title} subtitle={subtitle} label={L.approve} variant="primary" busy={busy} disabled={busy} onActivate={onApprove} />;
}
