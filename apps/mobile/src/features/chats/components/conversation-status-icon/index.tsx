import { View } from "react-native";

import { useAppTheme } from "@/hooks/use-app-theme";
import { IconSize } from "@/theme";

import type { ConversationState } from "../../utils/conversations";
import { CONVERSATION_STATUS_ICONS } from "../../utils/status-icon";
import RunningRing from "./running-ring";

export type ConversationStatusIconProps = {
  state: ConversationState;
  size?: number;
};

/** The same marks as the desktop sidebar. Decorative: the row around it says the state. */
const ConversationStatusIcon = ({ state, size = IconSize.md }: ConversationStatusIconProps) => {
  const { colors } = useAppTheme();
  const { icon: StatusIcon, color } = CONVERSATION_STATUS_ICONS[state];
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {StatusIcon ? <StatusIcon size={size} color={colors[color]} /> : <RunningRing size={size} color={colors[color]} />}
    </View>
  );
};

export default ConversationStatusIcon;
