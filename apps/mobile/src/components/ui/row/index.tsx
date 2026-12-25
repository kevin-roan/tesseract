import type { ReactNode } from "react";
import { View } from "react-native";
import { CaretRightIcon, CheckIcon, type Icon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import { ToneColors, type Tone } from "@/lib/tone";
import { IconSize, type ThemeColor } from "@/theme";

import Pressable from "../pressable";
import Spinner from "../spinner";
import Text from "../text";
import createStyles from "./styles";

export { default as SwitchRow, type SwitchRowProps } from "./switch-row";

export type RowProps = {
  title: string;
  subtitle?: string;
  /** A line below the subtitle, e.g. where a chat was forked from. */
  note?: ReactNode;
  /** Right of the title, e.g. a relative time. */
  meta?: string;
  icon?: Icon;
  iconColor?: ThemeColor;
  /** Replaces `icon`. */
  leading?: ReactNode;
  value?: string;
  trailing?: ReactNode;
  chevron?: boolean;
  /** Check mark, for pickers. */
  checked?: boolean;
  selected?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  loading?: boolean;
  wash?: string;
  /** Wash and leading edge that make the row stand out. */
  highlight?: Tone;
  /** Rendered behind the content, e.g. a gradient. */
  background?: ReactNode;
  titleLines?: number;
  subtitleLines?: number;
  monoSubtitle?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

const Row = ({
  title,
  subtitle,
  note,
  meta,
  icon: IconComponent,
  iconColor = "textSecondary",
  leading,
  value,
  trailing,
  chevron = false,
  checked,
  selected = false,
  destructive = false,
  disabled = false,
  loading = false,
  wash,
  highlight,
  background,
  titleLines = 1,
  subtitleLines = 1,
  monoSubtitle = false,
  onPress,
  onLongPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: RowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const { colors } = theme;
  const style = [styles.row, wash ? { backgroundColor: wash } : null, highlight ? { backgroundColor: colors[ToneColors[highlight].background] } : null, selected && styles.selected, disabled && styles.disabled];

  const content = (
    <>
      {background}
      {highlight ? <View style={[styles.edge, { backgroundColor: colors[ToneColors[highlight].foreground] }]} /> : null}
      {leading ?? (IconComponent ? (
        <View style={styles.leading}>
          <IconComponent size={IconSize.md} color={colors[destructive ? "danger" : iconColor]} />
        </View>
      ) : null)}
      <View style={styles.body}>
        <View style={styles.titleLine}>
          <Text variant="bodyStrong" color={destructive ? "danger" : "text"} numberOfLines={titleLines} style={styles.title}>
            {title}
          </Text>
          {meta ? (
            <Text variant="caption" color="textTertiary" numberOfLines={1} tabular>
              {meta}
            </Text>
          ) : null}
        </View>
        {subtitle ? (
          <Text variant={monoSubtitle ? "code" : "bodySmall"} color="textSecondary" numberOfLines={subtitleLines}>
            {subtitle}
          </Text>
        ) : null}
        {note}
      </View>
      {value || trailing || chevron || checked || loading ? (
        <View style={styles.trailing}>
          {value ? (
            <Text variant="bodySmall" color="textSecondary" numberOfLines={1} style={styles.value}>
              {value}
            </Text>
          ) : null}
          {trailing}
          {loading ? <Spinner /> : null}
          {checked ? <CheckIcon size={IconSize.sm} color={colors.accentStrong} /> : null}
          {chevron ? <CaretRightIcon size={IconSize.xs} color={colors.textTertiary} /> : null}
        </View>
      ) : null}
    </>
  );

  if (!onPress && !onLongPress) {
    return (
      <View style={style} testID={testID}>
        {content}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, value, meta].filter(Boolean).join(", ")}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected: checked ?? selected, disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onLongPress={onLongPress}
      style={style}
      testID={testID}
    >
      {content}
    </Pressable>
  );
};

export default Row;
