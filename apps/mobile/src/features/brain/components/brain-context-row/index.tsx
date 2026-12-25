import { memo } from "react";
import type { BrainContext } from "@tesseract/protocol";
import { BrainIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import { formatRelativeTime } from "@/features/sandbox/utils/format";

import { contextBadge, contextDetail } from "../../utils/contexts";

export type BrainContextRowProps = { context: BrainContext; now: number; onOpen: (id: string) => void };

const BrainContextRow = ({ context, now, onOpen }: BrainContextRowProps) => {
  const badge = contextBadge(context);
  const detail = contextDetail(context);
  const age = formatRelativeTime(context.updatedAt, now);
  return (
    <Row
      icon={BrainIcon}
      title={context.title}
      subtitle={detail || undefined}
      subtitleLines={2}
      meta={age}
      trailing={badge ? <Badge label={badge.label} tone={badge.tone} inline /> : undefined}
      chevron
      accessibilityLabel={[context.title, badge?.label, detail, age].filter(Boolean).join(", ")}
      onPress={() => onOpen(context.id)}
      testID={`brain-context-${context.id}`}
    />
  );
};

export default memo(BrainContextRow);
