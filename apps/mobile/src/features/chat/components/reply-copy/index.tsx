import { CheckIcon, CopyIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import { useCopyText } from "@/hooks/use-copy-text";

import { CONVERSATION_COPY } from "../../utils/content";

export type ReplyCopyProps = {
  text: string | null | undefined;
  testID?: string;
};

/** Copies Claude's reply as written, markdown included. */
const ReplyCopy = ({ text, testID }: ReplyCopyProps) => {
  const { copied, copy, canCopy } = useCopyText(text ?? "");
  if (!canCopy || !text?.trim()) return null;
  return (
    <IconButton
      compact
      icon={copied ? CheckIcon : CopyIcon}
      color={copied ? undefined : "textTertiary"}
      label={copied ? CONVERSATION_COPY.replyCopied : CONVERSATION_COPY.copyReply}
      onPress={() => void copy()}
      testID={testID}
    />
  );
};

export default ReplyCopy;
