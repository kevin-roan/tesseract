import { memo } from "react";
import { CheckCircleIcon, WrenchIcon, XCircleIcon } from "phosphor-react-native";
import type { AgentRunEvent } from "@tesseract/protocol";

import Markdown from "@/components/markdown";
import ReferencedImages from "@/features/attachments/components/referenced-images";
import Text from "@/components/ui/text";

import ToolRow from "../tool-row";

export type AgentEventProps = {
  event: AgentRunEvent;
};

const AgentEvent = ({ event }: AgentEventProps) => {
  switch (event.kind) {
    case "text":
      return (
        <>
          <Markdown color="bubbleAssistantText">{event.text}</Markdown>
          <ReferencedImages text={event.text} />
        </>
      );
    case "thinking":
      return (
        <Text variant="caption" color="textTertiary">
          {event.text}
        </Text>
      );
    case "tool_use":
      return <ToolRow icon={WrenchIcon} iconColor="textSecondary" tool={event.tool} summary={event.summary} />;
    case "tool_result":
      return (
        <ToolRow
          icon={event.isError ? XCircleIcon : CheckCircleIcon}
          iconColor={event.isError ? "danger" : "success"}
          tool={event.tool}
          summary={event.summary}
        />
      );
    case "system":
      return (
        <Text variant="caption" color="textTertiary">
          {event.text}
        </Text>
      );
  }
};

export default memo(AgentEvent);
