import { memo, useMemo } from "react";
import { View } from "react-native";
import { PauseIcon, PlayIcon } from "phosphor-react-native";

import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import Pressable from "@/components/ui/pressable";
import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

import Waveform from "../waveform";
import createStyles from "./styles";

export type VoiceBubbleProps = {
  playing: boolean;
  loading?: boolean;
  levels: number[];
  progress: number;
  durationLabel: string | null;
  onToggle: () => void;
  playLabel?: string;
  pauseLabel?: string;
};

const VoiceBubble = ({
  playing,
  loading = false,
  levels,
  progress,
  durationLabel,
  onToggle,
  playLabel = "Play voice message",
  pauseLabel = "Pause voice message",
}: VoiceBubbleProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ToggleIcon = playing ? PauseIcon : PlayIcon;

  return (
    <View style={styles.bubble}>
      <Pressable
        feedback="control"
        accessibilityRole="button"
        accessibilityLabel={playing ? pauseLabel : playLabel}
        accessibilityState={{ busy: loading }}
        onPress={onToggle}
        style={styles.toggle}
      >
        {loading ? (
          <Spinner color="textOnAccent" />
        ) : (
          <ToggleIcon size={IconSize.md} color={theme.colors.textOnAccent} weight="regular" />
        )}
      </Pressable>
      <Waveform levels={levels} progress={progress} activeColor="voiceActive" inactiveColor="textTertiary" />
      {durationLabel ? (
        <Text variant="label" color="textSecondary" style={styles.duration}>
          {durationLabel}
        </Text>
      ) : null}
    </View>
  );
};

export default memo(VoiceBubble);
