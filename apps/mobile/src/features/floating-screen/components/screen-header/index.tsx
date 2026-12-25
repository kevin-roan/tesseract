import { View } from "react-native";

import IconButton from "@/components/ui/icon-button";
import StatusDot from "@/components/ui/status-dot";
import Text from "@/components/ui/text";
import type { DesktopBadge } from "@/features/remote-desktop/types";
import type { ControlToggle } from "@/features/remote-desktop/utils/view";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { MaxFontSizeMultiplier } from "@/theme";

import { accessButton, FLOATING_SCREEN_COPY, FLOATING_SCREEN_ICONS } from "../../utils/content";
import createStyles from "./styles";

export type ScreenHeaderProps = {
  name: string;
  badge: DesktopBadge;
  /** `null` for a device, which is always controlled. */
  control: ControlToggle | null;
  onToggleAccess?: () => void;
  onExpand: () => void;
  onMinimize: () => void;
  onClose: () => void;
};

const ScreenHeader = ({ name, badge, control, onToggleAccess, onExpand, onMinimize, onClose }: ScreenHeaderProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.header} testID="floating-screen-header">
      <View style={styles.title}>
        <StatusDot tone={badge.tone} size="sm" />
        <Text
          variant="label"
          numberOfLines={1}
          accessibilityRole="header"
          accessibilityLabel={FLOATING_SCREEN_COPY.named(name, badge.label)}
          maxFontSizeMultiplier={MaxFontSizeMultiplier.chrome}
          style={styles.name}
        >
          {name}
        </Text>
      </View>
      {control ? <IconButton compact {...accessButton(control)} onPress={onToggleAccess} testID="floating-screen-access" /> : null}
      <IconButton compact icon={FLOATING_SCREEN_ICONS.expand} label={FLOATING_SCREEN_COPY.expand} onPress={onExpand} />
      <IconButton compact icon={FLOATING_SCREEN_ICONS.minimize} label={FLOATING_SCREEN_COPY.minimize} onPress={onMinimize} />
      <IconButton compact icon={FLOATING_SCREEN_ICONS.close} label={FLOATING_SCREEN_COPY.close} onPress={onClose} />
    </View>
  );
};

export default ScreenHeader;
