import { memo } from "react";
import type { VerdictChat } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import { ToneColors } from "@/lib/tone";

import { chatStatusMeta } from "../../utils/status";

export type VerdictChatRowProps = {
  chat: VerdictChat;
  project: string | null;
  onOpen: (chat: VerdictChat) => void;
};

const VerdictChatRow = ({ chat, project, onOpen }: VerdictChatRowProps) => {
  const status = chatStatusMeta(chat.status);
  const subtitle = chat.detail ?? project ?? undefined;
  return (
    <Row
      title={chat.title}
      subtitle={subtitle}
      subtitleLines={chat.status === "attention" ? 3 : 2}
      icon={status.icon}
      iconColor={ToneColors[status.tone].foreground}
      trailing={<Badge label={status.label} tone={status.tone} />}
      chevron
      accessibilityLabel={[chat.title, status.label, subtitle].filter(Boolean).join(", ")}
      onPress={() => onOpen(chat)}
      testID={`verdict-chat-${chat.agentRunId}`}
    />
  );
};

export default memo(VerdictChatRow);
