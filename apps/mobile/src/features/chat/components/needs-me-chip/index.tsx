import { CheckCircleIcon, CircleIcon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, IconSize, MaxFontSizeMultiplier } from "@/theme";

import { NEEDS_ME_COPY } from "../../utils/content";
import createStyles from "./styles";

export type NeedsMeChipProps = {
  active: boolean;
  disabled?: boolean;
  onToggle: () => void;
};

/** Marks the chat being written to, so the lists highlight it until the user has checked it. */
const NeedsMeChip = ({ active, disabled, onToggle }: NeedsMeChipProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const ink = active ? "background" : "success";
  const Mark = active ? CheckCircleIcon : CircleIcon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={NEEDS_ME_COPY.label}
      accessibilityHint={active ? NEEDS_ME_COPY.clear : NEEDS_ME_COPY.mark}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      hitSlop={HitSlop.sm}
      haptic="selection"
      onPress={onToggle}
      style={[styles.chip, active && styles.active]}
      testID="composer-needs-me"
    >
      <Mark size={IconSize.xs} color={theme.colors[ink]} />
      <Text variant="bodySmall" color={ink} numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
        {NEEDS_ME_COPY.label}
      </Text>
    </Pressable>
  );
};

export default NeedsMeChip;
