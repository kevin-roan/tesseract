import { View } from "react-native";

import SpeakButton from "@/features/speech/components/speak-button";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import ReplyCopy from "../reply-copy";
import ReplyFork from "../reply-fork";
import createStyles from "./styles";

export type ReplyActionsProps = {
  /** The run the reply belongs to. */
  id: string;
  text: string | null | undefined;
  /** Offered when a new chat can go on from this reply. */
  onFork?: (id: string) => void;
  copyTestID?: string;
  speakTestID?: string;
  forkTestID?: string;
};

/** What can be done with one of Claude's replies: copy it, have it read aloud, or fork the chat from it. */
const ReplyActions = ({ id, text, onFork, copyTestID, speakTestID, forkTestID }: ReplyActionsProps) => {
  const { styles } = useThemeStyles(createStyles);
  if (!text?.trim()) return null;
  return (
    <View style={styles.actions}>
      <ReplyCopy text={text} testID={copyTestID} />
      <SpeakButton id={id} text={text} testID={speakTestID} />
      {onFork ? <ReplyFork onPress={() => onFork(id)} testID={forkTestID} /> : null}
    </View>
  );
};

export default ReplyActions;
