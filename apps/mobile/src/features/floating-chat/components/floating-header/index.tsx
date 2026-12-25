import type { ReactNode } from "react";
import { View } from "react-native";
import { GestureDetector } from "react-native-gesture-handler";
import { CaretLeftIcon, CubeIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { IconSize, MaxFontSizeMultiplier } from "@/theme";

import { useWindowDrag } from "../../hooks/use-window-drag";
import { FLOATING_CHAT_COPY } from "../../utils/constants";
import RedactedText from "../redacted-text";
import createStyles from "./styles";

export type FloatingHeaderProps = {
  title: string;
  subtitle?: string;
  /** A line below the subtitle. */
  note?: ReactNode;
  tone?: Tone;
  live?: boolean;
  redacted?: boolean;
  /** Shows a back button in place of the brand mark. */
  onBack?: () => void;
  controls: ReactNode;
};

const FloatingHeader = ({ title, subtitle, note, tone, live, redacted = false, onBack, controls }: FloatingHeaderProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const drag = useWindowDrag();
  const header = (
    <View style={styles.header} collapsable={false} testID="floating-header">
      {onBack ? (
        <IconButton compact icon={CaretLeftIcon} label={FLOATING_CHAT_COPY.back} color="text" onPress={onBack} />
      ) : (
        <View style={styles.mark}>
          <CubeIcon size={IconSize.sm} weight="fill" color={theme.colors.accentStrong} />
        </View>
      )}
      <View style={styles.titles}>
        <RedactedText redacted={redacted} variant="label" numberOfLines={1} accessibilityRole="header" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.title}>
          {title}
        </RedactedText>
        {subtitle ? (
          <View style={styles.subtitle}>
            {tone ? <StatusDot tone={tone} live={live} size="sm" /> : null}
            <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.title}>
              {subtitle}
            </Text>
          </View>
        ) : null}
        {note}
      </View>
      {controls}
    </View>
  );
  return drag ? <GestureDetector gesture={drag}>{header}</GestureDetector> : header;
};

export default FloatingHeader;
