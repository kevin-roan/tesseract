import { View } from "react-native";
import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon, SlidersHorizontalIcon, XIcon } from "phosphor-react-native";

import Chip from "@/components/ui/chip";
import IconButton from "@/components/ui/icon-button";
import Progress from "@/components/ui/progress";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { useSpeechControls } from "../../hooks/use-speech-bar";
import { SPEECH_COPY } from "../../utils/content";
import createStyles from "./styles";

export type PlayerProps = { onOpenControls: () => void };

const Player = ({ onOpenControls }: PlayerProps) => {
  const { styles } = useThemeStyles(createStyles);
  const speech = useSpeechControls();
  const playLabel = speech.loading ? SPEECH_COPY.cancel : speech.paused ? SPEECH_COPY.resume : SPEECH_COPY.pause;
  return (
    <View style={styles.bar} testID="speech-bar">
      <Progress value={speech.progress} accessibilityLabel={SPEECH_COPY.progress} />
      <View style={styles.line}>
        <Text variant="bodySmall" color="textSecondary" numberOfLines={1} style={styles.sentence} testID="speech-sentence">
          {speech.sentence || SPEECH_COPY.preparing}
        </Text>
        <IconButton compact icon={XIcon} label={SPEECH_COPY.stop} onPress={speech.stop} testID="speech-stop" />
      </View>
      <View style={styles.line}>
        <IconButton compact icon={SkipBackIcon} label={SPEECH_COPY.back} disabled={speech.loading} onPress={speech.back} testID="speech-back" />
        <IconButton
          compact
          icon={speech.paused ? PlayIcon : PauseIcon}
          color="text"
          label={playLabel}
          loading={speech.loading}
          cancellable
          onPress={speech.playPause}
          testID="speech-play-pause"
        />
        <IconButton compact icon={SkipForwardIcon} label={SPEECH_COPY.forward} disabled={speech.loading} onPress={speech.forward} testID="speech-forward" />
        <View style={styles.spacer} />
        <Chip label={speech.speed} accessibilityHint={SPEECH_COPY.speedHint} onPress={speech.cycleSpeed} testID="speech-speed" />
        <IconButton compact icon={SlidersHorizontalIcon} label={SPEECH_COPY.controls} onPress={onOpenControls} testID="speech-controls" />
      </View>
    </View>
  );
};

export default Player;
