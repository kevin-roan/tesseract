import { StyleSheet } from "react-native";
import { CaretDownIcon, LinkIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { IconSize, MaxFontSizeMultiplier, MinTouchTarget, type Theme } from "@/theme";

import Badge from "../badge";
import Pressable from "../pressable";
import Text from "../text";

export { default as MachineSheet, type MachineSheetProps, type MachineItem } from "./machine-sheet";

export type MachineSwitcherProps = {
  name: string;
  tone: Tone;
  /** Spoken connection state, e.g. "Online". */
  statusLabel: string;
  live?: boolean;
  badge?: string;
  onPress: () => void;
  testID?: string;
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    root: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: MinTouchTarget, alignSelf: "flex-start", maxWidth: "100%" },
    name: { flexShrink: 1 },
  });

const MachineSwitcher = ({ name, tone, statusLabel, live, badge, onPress, testID = "machine-switcher" }: MachineSwitcherProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const online = tone === "success" || Boolean(live);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, badge, statusLabel].filter(Boolean).join(", ")}
      haptic="tap"
      onPress={onPress}
      style={styles.root}
      testID={testID}
    >
      <LinkIcon size={IconSize.sm} weight="bold" color={online ? theme.colors.accent : theme.colors.textTertiary} />
      <Text variant="h2" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.heading} style={styles.name}>
        {name}
      </Text>
      {badge ? <Badge label={badge} inline /> : null}
      <CaretDownIcon size={IconSize.xs} color={theme.colors.textTertiary} />
    </Pressable>
  );
};

export default MachineSwitcher;
