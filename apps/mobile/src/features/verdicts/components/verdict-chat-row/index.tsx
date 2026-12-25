import { memo } from "react";
import type { VerdictChat } from "@tesseract/protocol";

import Badge from "@/components/ui/badge";
import Row from "@/components/ui/row";
import ForkedFrom from "@/features/chats/components/forked-from";
import { forkText, type ForkOrigin } from "@/features/chats/utils/forks";
import { ToneColors } from "@/lib/tone";

import { chatStatusMeta } from "../../utils/status";

export type VerdictChatRowProps = {
  chat: VerdictChat;
  project: string | null;
  fork?: ForkOrigin | null;
  onOpen: (chat: VerdictChat) => void;
};

const VerdictChatRow = ({ chat, project, fork, onOpen }: VerdictChatRowProps) => {
  const status = chatStatusMeta(chat.status);
  const subtitle = chat.detail ?? project ?? undefined;
  return (
    <Row
      title={chat.title}
      subtitle={subtitle}
      subtitleLines={chat.status === "failed" ? 8 : chat.status === "attention" ? 3 : 2}
      note={<ForkedFrom origin={fork} />}
      icon={status.icon}
      iconColor={ToneColors[status.tone].foreground}
      trailing={<Badge label={status.label} tone={status.tone} />}
      chevron
      accessibilityLabel={[chat.title, status.label, subtitle, fork ? forkText(fork) : null].filter(Boolean).join(", ")}
      onPress={() => onOpen(chat)}
      testID={`verdict-chat-${chat.agentRunId}`}
    />
  );
};

export default memo(VerdictChatRow);
