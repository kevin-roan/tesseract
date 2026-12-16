import { useState } from "react";
import { View } from "react-native";
import type { Icon } from "phosphor-react-native";

import Pressable from "@/components/ui/pressable";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { HitSlop, IconSize, type ThemeColor } from "@/theme";

import createStyles from "./styles";

export type ToolRowProps = {
  icon: Icon;
  iconColor: ThemeColor;
  tool: string | null;
  summary: string;
};

/** One tool step on a single line; tap to read all of it. */
const ToolRow = ({ icon: IconComponent, iconColor, tool, summary }: ToolRowProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const [expanded, setExpanded] = useState(false);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[tool, summary].filter(Boolean).join(", ")}
      accessibilityState={{ expanded }}
      hitSlop={HitSlop.sm}
      onPress={() => setExpanded((open) => !open)}
      style={styles.tool}
    >
      <View style={styles.icon}>
        <IconComponent size={IconSize.xs} color={theme.colors[iconColor]} />
      </View>
      {tool ? (
        <Text variant="label" color="textSecondary" numberOfLines={1}>
          {tool}
        </Text>
      ) : null}
      <Text variant="code" color="textTertiary" numberOfLines={expanded ? undefined : 1} style={styles.summary}>
        {summary}
      </Text>
    </Pressable>
  );
};

export default ToolRow;
