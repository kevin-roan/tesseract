import { useCallback, useRef } from "react";
import { ScrollView } from "react-native";

import Text from "@/components/ui/text";
import { useStickToBottom } from "@/hooks/use-stick-to-bottom";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import type { DictationTranscript } from "../../types";
import createStyles from "./styles";

export type LiveTranscriptProps = {
  transcript: DictationTranscript;
  /** Shown until the first word is heard. */
  placeholder: string;
};

const LiveTranscript = ({ transcript: { settled, interim }, placeholder }: LiveTranscriptProps) => {
  const { styles } = useThemeStyles(createStyles);
  const scrollRef = useRef<ScrollView>(null);
  const { scrollProps } = useStickToBottom(useCallback(() => scrollRef.current, []));

  return (
    <ScrollView
      ref={scrollRef}
      {...scrollProps}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}
      testID="live-transcript"
    >
      {settled || interim ? (
        <Text>
          {settled}
          {interim ? <Text color="textSecondary">{settled ? ` ${interim}` : interim}</Text> : null}
        </Text>
      ) : (
        <Text color="textTertiary">{placeholder}</Text>
      )}
    </ScrollView>
  );
};

export default LiveTranscript;
