import { DEVICE_VOICE_ID, PIPER_VOICE_PREFIX } from "@tesseract/protocol";
import { TrashIcon } from "phosphor-react-native";
import { FlatList, StyleSheet, View, type ListRenderItem } from "react-native";

import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import IconButton from "@/components/ui/icon-button";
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
  piper: SpeechSheetState["piper"];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
};

const createStyles = ({ spacing, gutter }: Theme) =>
  StyleSheet.create({
    list: { flexGrow: 0, flexShrink: 1 },
    empty: { paddingHorizontal: gutter, paddingVertical: spacing.sm },
    piper: { flexDirection: "row", alignItems: "center", paddingRight: gutter },
    piperVoice: { flex: 1 },
    heading: { paddingHorizontal: gutter, paddingTop: spacing.md, paddingBottom: spacing.xs },
  });

const keyOf = (voice: SpeechVoice) => voice.id;

const VoiceList = ({ voices, piper, selectedId, onSelect }: VoiceListProps) => {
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
  const heading = (title: string) => (
    <View style={styles.heading}>
      <Text variant="caption" color="textTertiary">
        {title}
      </Text>
    </View>
  );
  return (
    <FlatList
      style={styles.list}
      data={voices.voices}
      extraData={selectedId}
      keyExtractor={keyOf}
      renderItem={renderItem}
      ListHeaderComponent={
        <>
          <Row
            title={SPEECH_COPY.automatic}
            subtitle={SPEECH_COPY.automaticDetail}
            checked={selectedId === null}
            onPress={() => onSelect(null)}
            testID="speech-voice-automatic"
          />
          {piper.voices.length > 0 ? heading(SPEECH_COPY.piperTitle) : null}
          {piper.voices.map((voice) => {
            const id = `${PIPER_VOICE_PREFIX}${voice.id}`;
            return (
              <View key={voice.id} style={styles.piper}>
                <View style={styles.piperVoice}>
                  <Row
                    title={voice.name}
                    subtitle={
                      voice.installing
                        ? SPEECH_COPY.piperDownloading(voice.progress)
                        : (voice.error ?? SPEECH_COPY.piperDetail(voice.accent, voice.quality, voice.sizeBytes))
                    }
                    trailing={voice.installed || voice.installing ? undefined : <Badge label={SPEECH_COPY.download} />}
                    checked={voice.installed ? selectedId === id : undefined}
                    onPress={() => (voice.installed ? onSelect(id) : piper.download(voice.id))}
                    testID={`speech-piper-${voice.id}`}
                  />
                </View>
                {voice.installed ? (
                  <IconButton compact icon={TrashIcon} label={SPEECH_COPY.deleteVoice(voice.name)} onPress={() => piper.remove(voice.id)} testID={`speech-piper-${voice.id}-delete`} />
                ) : null}
              </View>
            );
          })}
          {heading(SPEECH_COPY.deviceTitle)}
          <Row
            title={SPEECH_COPY.defaultVoice}
            subtitle={SPEECH_COPY.defaultVoiceDetail}
            checked={selectedId === DEVICE_VOICE_ID}
            onPress={() => onSelect(DEVICE_VOICE_ID)}
            testID="speech-voice-default"
          />
        </>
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
