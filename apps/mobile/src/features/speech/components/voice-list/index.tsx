import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Row from "@/components/ui/row";
import { SkeletonRows } from "@/components/ui/skeleton";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Theme } from "@/theme";

import type { SpeechSheetState } from "../../hooks/use-speech-sheet";
import type { SpeechVoice } from "../../types";
import { SPEECH_COPY } from "../../utils/content";
import { voiceLanguage } from "../../utils/voices";

export type VoiceListProps = {
  voices: SpeechSheetState["voices"];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    list: { flexGrow: 0, flexShrink: 1 },
    empty: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
  });

const keyOf = (voice: SpeechVoice) => voice.id;

const VoiceList = ({ voices, selectedId, onSelect }: VoiceListProps) => {
  const { styles } = useThemeStyles(createStyles);
  const renderItem: ListRenderItem<SpeechVoice> = ({ item }) => (
    <Row
      title={item.name}
      subtitle={voiceLanguage(item)}
      trailing={item.enhanced ? <Badge label={SPEECH_COPY.enhanced} /> : undefined}
      accessibilityLabel={[item.name, voiceLanguage(item), item.enhanced ? SPEECH_COPY.enhanced : null].filter(Boolean).join(", ")}
      checked={item.id === selectedId}
      onPress={() => onSelect(item.id)}
      testID={`speech-voice-${item.id}`}
    />
  );
  return (
    <FlatList
      style={styles.list}
      data={voices.voices}
      extraData={selectedId}
      keyExtractor={keyOf}
      renderItem={renderItem}
      ListHeaderComponent={
        <Row
          title={SPEECH_COPY.defaultVoice}
          subtitle={SPEECH_COPY.defaultVoiceDetail}
          checked={selectedId === null}
          onPress={() => onSelect(null)}
          testID="speech-voice-default"
        />
      }
      ListEmptyComponent={
        voices.loading ? (
          <SkeletonRows />
        ) : (
          <View style={styles.empty}>
            <Text variant="bodySmall" color="textSecondary">
              {SPEECH_COPY.noVoices}
            </Text>
          </View>
        )
      }
      ListFooterComponent={
        voices.toggleAll ? (
          <Button label={voices.showAll ? SPEECH_COPY.deviceVoices : SPEECH_COPY.allVoices} variant="ghost" stretch onPress={voices.toggleAll} testID="speech-voices-all" />
        ) : null
      }
      testID="speech-voices"
    />
  );
};

export default VoiceList;
