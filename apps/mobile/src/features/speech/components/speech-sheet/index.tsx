import { View } from "react-native";
import { PlayIcon, StopIcon, UserSoundIcon } from "phosphor-react-native";

import Button from "@/components/ui/button";
import Notice from "@/components/ui/notice";
import Row from "@/components/ui/row";
import Sheet from "@/components/ui/sheet";
import Slider from "@/components/ui/slider";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useSpeechSheet } from "../../hooks/use-speech-sheet";
import { SPEECH_COPY } from "../../utils/content";
import VoiceList from "../voice-list";
import createStyles from "./styles";

export type SpeechSheetProps = {
  visible: boolean;
  onClose: () => void;
};

/** Speed, pitch, volume and voice. The voices are a second page of the same sheet, as iOS can't stack two modals reliably. */
const SpeechSheet = ({ visible, onClose }: SpeechSheetProps) => {
  const { styles } = useThemeStyles(createStyles);
  const speech = useSpeechSheet(visible);
  const picking = speech.page === "voices";
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      onDismissed={speech.showControls}
      title={picking ? SPEECH_COPY.voice : SPEECH_COPY.title}
      scroll={!picking}
      flush
      footer={
        <>
          {speech.sampleError ? (
            <Notice tone="danger" title={SPEECH_COPY.sampleFailed} message={speech.sampleError} dismissLabel={SPEECH_COPY.dismiss} onDismiss={speech.dismissError} />
          ) : null}
          <View style={styles.actions}>
            <View style={styles.action}>
              <Button
                label={speech.sampling ? SPEECH_COPY.stopPreview : SPEECH_COPY.preview}
                icon={speech.sampling ? StopIcon : PlayIcon}
                variant="secondary"
                stretch
                disabled={speech.reading}
                onPress={speech.preview}
                testID="speech-preview"
              />
            </View>
            {picking ? (
              <View style={styles.action}>
                <Button label={SPEECH_COPY.done} stretch onPress={speech.showControls} testID="speech-voices-done" />
              </View>
            ) : null}
          </View>
        </>
      }
      testID="speech-sheet"
    >
      {picking ? (
        <VoiceList voices={speech.voices} piper={speech.piper} selectedId={speech.voiceId} onSelect={speech.selectVoice} />
      ) : (
        <>
          <View style={styles.levels}>
            {speech.levels.map(({ level, ...slider }) => (
              <Slider key={level} {...slider} testID={`speech-${level}`} />
            ))}
          </View>
          <Row icon={UserSoundIcon} title={SPEECH_COPY.voice} value={speech.voiceLabel} chevron onPress={speech.openVoices} testID="speech-voice" />
          {speech.reading ? (
            <View style={styles.note}>
              <Text variant="caption" color="textTertiary">
                {SPEECH_COPY.liveNote}
              </Text>
            </View>
          ) : null}
          <Button label={SPEECH_COPY.reset} variant="ghost" stretch disabled={!speech.canReset} onPress={speech.reset} testID="speech-reset" />
        </>
      )}
    </Sheet>
  );
};

export default SpeechSheet;
