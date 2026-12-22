import { View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { ToneColors } from "@/lib/tone";
import { IconSize } from "@/theme";

import type { NetworkQuality } from "../../types";
import { DESKTOP_ICONS, DESKTOP_VIEW_COPY } from "../../utils/content";
import { QUALITY_TONES } from "../../utils/view";

export type QualityIconProps = { quality: NetworkQuality };

const QualityIcon = ({ quality }: QualityIconProps) => {
  const { colors } = useAppTheme();
  const IconComponent = DESKTOP_ICONS.quality[quality];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={DESKTOP_VIEW_COPY.quality[quality]} testID="desktop-quality">
      <IconComponent size={IconSize.md} weight="bold" color={colors[ToneColors[QUALITY_TONES[quality]].foreground]} />
    </View>
  );
};

export default QualityIcon;
