import type { ReactNode } from "react";
import { View } from "react-native";
import { CaretLeftIcon } from "phosphor-react-native";

import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { MaxFontSizeMultiplier } from "@/theme";

import IconButton from "../icon-button";
import StatusDot from "../status-dot";
import Text from "../text";
import { HeaderActions, type HeaderAction } from "./header-actions";
import createStyles from "./styles";

export type { HeaderAction };

export type HeaderProps = {
  title?: string;
  subtitle?: string;
  /** A line below the subtitle. */
  note?: ReactNode;
  /** Dot before the subtitle. */
  tone?: Tone;
  live?: boolean;
  onBack?: () => void;
  /** Only as tall as its buttons. */
  compact?: boolean;
  backLabel?: string;
  actions?: readonly HeaderAction[];
  /** Between the titles and the actions, e.g. a badge. */
  accessory?: ReactNode;
  /** Replaces the titles, e.g. the machine switcher on a tab. */
  children?: ReactNode;
  testID?: string;
};

const Header = ({ title, subtitle, note, tone, live, onBack, compact = false, backLabel = "Back", actions = [], accessory, children, testID }: HeaderProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={[styles.header, compact && styles.compact, !onBack && styles.rooted]} testID={testID}>
      {onBack ? <IconButton icon={CaretLeftIcon} label={backLabel} color="text" onPress={onBack} /> : null}
      <View style={styles.titles}>
        {children ?? (
          <>
            <Text variant="h4" numberOfLines={1} accessibilityRole="header" maxFontSizeMultiplier={MaxFontSizeMultiplier.heading}>
              {title}
            </Text>
            {subtitle ? (
              <View style={styles.subtitle}>
                {tone ? <StatusDot tone={tone} live={live} size="sm" /> : null}
                <Text
                  variant="caption"
                  color="textSecondary"
                  numberOfLines={1}
                  maxFontSizeMultiplier={MaxFontSizeMultiplier.heading}
                  style={styles.subtitleText}
                >
                  {subtitle}
                </Text>
              </View>
            ) : null}
            {note}
          </>
        )}
      </View>
      {accessory}
      <View style={styles.actions}>
        <HeaderActions actions={actions} />
      </View>
    </View>
  );
};

export default Header;
