import { useMemo } from "react";
import { View } from "react-native";
import { ArrowClockwiseIcon, CheckIcon, TrashIcon } from "phosphor-react-native";

import Spinner from "@/components/ui/spinner";
import Text from "@/components/ui/text";
import Pressable from "@/components/ui/pressable";
import { useAppTheme } from "@/hooks/use-app-theme";
import { HitSlop, IconSize } from "@/theme";

import type { DictationTranscript, VoicePhase } from "../../types";
import LiveTranscript from "../live-transcript";
import LiveWaveform from "../live-waveform";
import RecordingDot from "../recording-dot";
import createStyles from "./styles";

export type RecordingBarProps = {
  phase: Exclude<VoicePhase, "idle">;
  levels: number[];
  elapsedLabel: string;
  statusLabel?: string;
  /** Words heard so far, above the waveform; null for recordings transcribed afterwards. */
  transcript?: DictationTranscript | null;
  transcriptPlaceholder?: string;
  error?: string | null;
  onCancel: () => void;
  /** Stops recording and transcribes into the composer, where the user can edit before sending. */
  onFinish: () => void;
  onRetry: () => void;
};

const RecordingBar = ({
  phase,
  levels,
  elapsedLabel,
  statusLabel,
  transcript = null,
  transcriptPlaceholder = "",
  error,
  onCancel,
  onFinish,
  onRetry,
}: RecordingBarProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const recording = phase === "recording";
  const failed = phase === "failed";

  return (
    <View style={styles.container}>
      {transcript ? <LiveTranscript transcript={transcript} placeholder={transcriptPlaceholder} /> : null}
      <View style={styles.row}>
        <Pressable
          feedback="control"
          accessibilityRole="button"
          accessibilityLabel={recording ? "Cancel recording" : "Discard recording"}
          hitSlop={HitSlop.sm}
          onPress={onCancel}
          disabled={phase === "transcribing"}
          style={[styles.cancel, phase === "transcribing" && styles.disabled]}
        >
          <TrashIcon size={IconSize.md} color={theme.colors.danger} />
        </Pressable>
        {recording ? <RecordingDot /> : null}
        <LiveWaveform levels={levels} live={recording} />
        <Text variant="label" color="textSecondary" style={styles.elapsed}>
          {elapsedLabel}
        </Text>
        {phase === "transcribing" ? (
          <View style={styles.action} accessibilityLabel={statusLabel} accessibilityRole="progressbar">
            <Spinner color="textOnAccent" />
          </View>
        ) : (
          <Pressable
            feedback="control"
            accessibilityRole="button"
            accessibilityLabel={failed ? "Retry voice message" : "Finish recording"}
            hitSlop={HitSlop.sm}
            onPress={failed ? onRetry : onFinish}
            style={styles.action}
          >
            {failed ? (
              <ArrowClockwiseIcon size={IconSize.md} color={theme.colors.textOnAccent} weight="regular" />
            ) : (
              <CheckIcon size={IconSize.md} color={theme.colors.textOnAccent} weight="regular" />
            )}
          </Pressable>
        )}
      </View>
      {phase === "transcribing" && statusLabel ? (
        <Text variant="caption" color="textSecondary" style={styles.status}>
          {statusLabel}
        </Text>
      ) : null}
      {failed && error ? (
        <Text variant="caption" color="danger" style={styles.status} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
};

export default RecordingBar;
