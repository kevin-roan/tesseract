import { StyleSheet, View } from "react-native";
import { XIcon, type Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors, type Tone } from "@/lib/tone";
import { ToneIcons } from "@/lib/tone-icon";
import { HitSlop, IconSize, type Theme } from "@/theme";

import Pressable from "../pressable";
import Text from "../text";

export type NoticeProps = {
  message: string;
  title?: string;
  tone?: Tone;
  icon?: Icon;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  dismissLabel?: string;
  testID?: string;
};

const createStyles = ({ spacing, radius }: Theme) =>
  StyleSheet.create({
    notice: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderRadius: radius.md },
    body: { flex: 1, gap: spacing.xs },
  });

const Notice = ({ message, title, tone = "info", icon, actionLabel, onAction, onDismiss, dismissLabel = "Dismiss", testID }: NoticeProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { foreground, background } = ToneColors[tone];
  const IconComponent = icon ?? ToneIcons[tone];

  return (
    <View style={[styles.notice, { backgroundColor: theme.colors[background] }]} accessibilityRole={tone === "danger" ? "alert" : undefined} testID={testID}>
      <IconComponent size={IconSize.md} color={theme.colors[foreground]} />
      <View style={styles.body}>
        {title ? <Text variant="bodyStrong">{title}</Text> : null}
        <Text variant="bodySmall" color={title ? "textSecondary" : "text"}>
          {message}
        </Text>
        {actionLabel && onAction ? (
          <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} hitSlop={HitSlop.lg} haptic="tap" onPress={onAction}>
            <Text variant="label" color={foreground}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {onDismiss ? (
        <Pressable accessibilityRole="button" accessibilityLabel={dismissLabel} hitSlop={HitSlop.lg} onPress={onDismiss}>
          <XIcon size={IconSize.sm} color={theme.colors.textTertiary} />
        </Pressable>
      ) : null}
    </View>
  );
};

export default Notice;
