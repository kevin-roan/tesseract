import { memo } from "react";
import type { VerdictAction, VerdictActionResult } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";

import { actionIcon, actionStateMeta, actionSubject, actionTitle } from "../../utils/status";

export type VerdictActionRowProps = {
  action: VerdictAction;
  result: VerdictActionResult | undefined;
  index: number;
};

const VerdictActionRow = ({ action, result, index }: VerdictActionRowProps) => {
  const state = actionStateMeta(result?.state ?? "pending");
  const title = `${index + 1}. ${actionTitle(action)}`;
  const subtitle = result?.detail ?? actionSubject(action) ?? undefined;
  return (
    <Row
      title={title}
      subtitle={subtitle}
      subtitleLines={result?.state === "failed" ? 4 : 2}
      monoSubtitle={action.kind === "command" || result?.detail != null}
      icon={actionIcon(action)}
      trailing={<Badge label={state.label} tone={state.tone} />}
      loading={result?.state === "running"}
      accessibilityLabel={[title, state.label, subtitle].filter(Boolean).join(", ")}
      testID={`verdict-action-${index}`}
    />
  );
};

export default memo(VerdictActionRow);
