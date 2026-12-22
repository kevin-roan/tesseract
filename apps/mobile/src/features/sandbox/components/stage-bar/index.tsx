import type { ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { ArrowLeftIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import IconButton from "@/components/ui/icon-button";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import type { Tone } from "@/lib/tone";
import { MaxFontSizeMultiplier } from "@/theme";

import { STAGE_COPY } from "../../utils/display";
import createStyles from "./styles";

export type StageBarProps = {
  title: string;
  subtitle?: string;
  status: { tone: Tone; label: string };
  onBack: () => void;
  /** Between the titles and the actions, e.g. a connection quality icon. */
  accessory?: ReactNode;
  actions: readonly HeaderAction[];
};

/** Compact bar over a full-bleed page. The actions scroll sideways when they don't fit. */
const StageBar = ({ title, subtitle, status, onBack, accessory, actions }: StageBarProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.bar}>
      <IconButton icon={ArrowLeftIcon} label={STAGE_COPY.back} color="text" onPress={onBack} />
      <View style={styles.titles}>
        <Text variant="label" numberOfLines={1} accessibilityRole="header" maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}>
          {title}
        </Text>
        <View style={styles.status}>
          <StatusDot tone={status.tone} size="sm" />
          <Text variant="caption" color="textSecondary" numberOfLines={1} maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome} style={styles.statusText}>
            {[status.label, subtitle].filter(Boolean).join(" · ")}
          </Text>
        </View>
      </View>
      {accessory}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.actions} contentContainerStyle={styles.actionsContent}>
        {actions.map(({ id, ...action }) => (
          <IconButton key={id} {...action} testID={`stage-${id}`} />
        ))}
      </ScrollView>
    </View>
  );
};

export default StageBar;
