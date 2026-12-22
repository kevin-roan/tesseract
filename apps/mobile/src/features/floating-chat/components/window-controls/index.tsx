import { View } from "react-native";
import { ArrowsOutSimpleIcon, DetectiveIcon, MinusIcon, XIcon } from "phosphor-react-native";

import IconButton from "@/components/ui/icon-button";
import { useThemeStyles } from "@/hooks/use-theme-styles";

import { FLOATING_CHAT_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type WindowControlsProps = {
  incognito: { on: boolean; toggle: () => void };
  onExpand: () => void;
  onMinimize: () => void;
  onClose: () => void;
};

const WindowControls = ({ incognito, onExpand, onMinimize, onClose }: WindowControlsProps) => {
  const { styles } = useThemeStyles(createStyles);
  return (
    <View style={styles.controls}>
      <IconButton
        compact
        icon={DetectiveIcon}
        label={incognito.on ? FLOATING_CHAT_COPY.incognitoOn : FLOATING_CHAT_COPY.incognitoOff}
        active={incognito.on}
        onPress={incognito.toggle}
      />
      <IconButton compact icon={ArrowsOutSimpleIcon} label={FLOATING_CHAT_COPY.expand} onPress={onExpand} />
      <IconButton compact icon={MinusIcon} label={FLOATING_CHAT_COPY.minimize} onPress={onMinimize} />
      <IconButton compact icon={XIcon} label={FLOATING_CHAT_COPY.close} onPress={onClose} />
    </View>
  );
};

export default WindowControls;
