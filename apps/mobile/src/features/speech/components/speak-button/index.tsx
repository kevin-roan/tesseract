import IconButton from "@/components/ui/icon-button";

import { useReplySpeech } from "../../hooks/use-reply-speech";
import { SPEAK_FACES } from "../../utils/content";

export type SpeakButtonProps = {
  id: string;
  text: string;
  testID?: string;
};

const SpeakButton = ({ id, text, testID }: SpeakButtonProps) => {
  const { available, status, disabled, press } = useReplySpeech(id, text);
  if (!available) return null;
  const active = status !== "idle";
  return (
    <IconButton
      compact
      {...SPEAK_FACES[status]}
      active={active}
      color={active ? "accentStrong" : "textTertiary"}
      loading={status === "loading"}
      cancellable
      disabled={disabled}
      onPress={press}
      testID={testID}
    />
  );
};

export default SpeakButton;
