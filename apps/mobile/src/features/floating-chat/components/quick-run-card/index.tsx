import { View } from "react-native";
import { CheckIcon, DesktopIcon, StopIcon } from "phosphor-react-native";

import Badge from "@/components/ui/badge";
import IconButton from "@/components/ui/icon-button";
import Pressable from "@/components/ui/pressable";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { ISLAND_COPY } from "@/features/island/utils/constants";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { IconSize } from "@/theme";

import type { QuickRunItem } from "../../hooks/use-quick-runs";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import RedactedText from "../redacted-text";
import createStyles from "./styles";

export type QuickRunCardProps = {
  item: QuickRunItem;
  machine: string | null;
  redacted: boolean;
  onOpen: () => void;
  onSettle: () => void;
  /** Offered while the chat works. */
  onStop?: () => void;
};

const QuickRunCard = ({ item, machine, redacted, onOpen, onSettle, onStop }: QuickRunCardProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const ProjectIcon = item.projectIcon;
  const AgentIcon = item.agent.icon;
  const title = redacted ? FLOATING_CHAT_COPY.hidden : item.title;
  return (
    <View style={styles.card} testID={`quick-run-${item.key}`}>
      <Pressable
        haptic="tap"
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityValue={{ text: item.attention ? FLOATING_CHAT_COPY.needsYou : item.state }}
        onPress={onOpen}
        style={styles.body}
      >
        <View style={styles.line}>
          <ProjectIcon size={IconSize.xs} color={colors.textSecondary} />
          <RedactedText redacted={redacted} variant="caption" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {item.project}
          </RedactedText>
          {item.attention ? (
            <Badge label={FLOATING_CHAT_COPY.needsYou} tone="warning" inline />
          ) : (
            <StatusDot tone={item.tone} live={item.running} size="sm" label={item.state} />
          )}
        </View>
        <RedactedText redacted={redacted} variant="label" numberOfLines={1} style={styles.title}>
          {item.title}
        </RedactedText>
        <View style={styles.line}>
          {machine ? <DesktopIcon size={IconSize.xs} color={colors.textSecondary} /> : null}
          <RedactedText redacted={redacted} variant="caption" color="textSecondary" numberOfLines={1} style={styles.shrink}>
            {machine}
          </RedactedText>
          <View style={styles.spacer} />
          <Text variant="caption" color="textTertiary" tabular>
            {item.time}
          </Text>
          <AgentIcon size={IconSize.xs} color={colors.textSecondary} />
        </View>
      </Pressable>
      <View style={styles.actions}>
        <IconButton compact icon={CheckIcon} label={FLOATING_CHAT_COPY.settleRun(title)} onPress={onSettle} />
        {onStop ? <IconButton compact icon={StopIcon} label={ISLAND_COPY.stop(title)} color="danger" onPress={onStop} /> : null}
      </View>
    </View>
  );
};

export default QuickRunCard;
