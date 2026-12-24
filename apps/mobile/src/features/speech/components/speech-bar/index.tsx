import { View } from "react-native";

import Notice from "@/components/ui/notice";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useSpeechBar } from "../../hooks/use-speech-bar";
import { SPEECH_COPY } from "../../utils/content";
import SpeechSheet from "../speech-sheet";
import Player from "./player";
import createStyles from "./styles";

export type SpeechBarProps = {
  /** The chat's replies; the bar only shows while one of them is read. */
  ids: readonly string[];
};

/** Controls for the reply being read. The sheet outlives the bar, so it stays open when the reading ends. */
const SpeechBar = ({ ids }: SpeechBarProps) => {
  const { styles } = useThemeStyles(createStyles);
  const { status, error, dismissError, openSheet, sheet } = useSpeechBar(ids);
  return (
    <>
      {status !== "idle" ? (
        <Player onOpenControls={openSheet} />
      ) : error ? (
        <View style={styles.bar}>
          <Notice tone="danger" title={SPEECH_COPY.failed} message={error} dismissLabel={SPEECH_COPY.dismiss} onDismiss={dismissError} testID="speech-error" />
        </View>
      ) : null}
      <SpeechSheet {...sheet} />
    </>
  );
};

export default SpeechBar;
