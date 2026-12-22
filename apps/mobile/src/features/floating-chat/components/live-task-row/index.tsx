import { View } from "react-native";
import { CubeIcon, StopIcon, TerminalIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { ISLAND_COPY } from "@/features/island/utils/constants";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { LiveTask } from "../../hooks/use-live-tasks";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import RedactedText from "../redacted-text";
import createStyles from "./styles";

export type LiveTaskRowProps = {
  task: LiveTask;
  redacted: boolean;
  onOpen: () => void;
  onStop: () => void;
};

const LiveTaskRow = ({ task, redacted, onOpen, onStop }: LiveTaskRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const command = task.kind === "command";
  const IconComponent = command ? TerminalIcon : CubeIcon;
  const detail = command ? task.caption : task.headline;
  return (
    <View style={styles.row} testID={`live-task-${task.id}`}>
      <Pressable
        haptic="tap"
        accessibilityRole="button"
        accessibilityLabel={redacted ? FLOATING_CHAT_COPY.hidden : task.title}
        accessibilityHint={command ? FLOATING_CHAT_COPY.openOutput : undefined}
        onPress={onOpen}
        style={styles.body}
      >
        <IconComponent size={IconSize.sm} weight="fill" color={theme.colors.accentStrong} />
        <RedactedText redacted={redacted} variant="bodySmall" numberOfLines={1} style={styles.title}>
          {task.title}
        </RedactedText>
        <Text variant="caption" color={task.waiting ? "warning" : "textSecondary"} tabular numberOfLines={1}>
          {redacted && command ? null : detail}
        </Text>
      </Pressable>
      <IconButton compact icon={StopIcon} label={ISLAND_COPY.stop(redacted ? FLOATING_CHAT_COPY.hidden : task.title)} color="danger" loading={task.stopping} onPress={onStop} />
    </View>
  );
};

export default LiveTaskRow;
