import { useState, type ReactNode } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { TrayArrowDownIcon } from "phosphor-react-native";

import Text from "@/components/ui/text";
import { useThemeStyles } from "@/hooks/use-theme-styles";
import { DropTargetView, type SharedItem } from "@/modules/tesseract-island";
import { IconSize } from "@/theme";

import { DROP_COPY } from "../../utils/constants";
import createStyles from "./styles";

export type DropZoneProps = {
  onDrop: (items: SharedItem[]) => void;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/** Takes images, files, text and links dragged in from any app, and says so while they hover. */
const DropZone = ({ onDrop, enabled = true, style, children }: DropZoneProps) => {
  const { theme, styles } = useThemeStyles(createStyles);
  const [active, setActive] = useState(false);

  return (
    <DropTargetView enabled={enabled} onActiveChange={setActive} onDrop={onDrop} style={style}>
      {children}
      {active ? (
        <View style={styles.highlight} pointerEvents="none" testID="drop-highlight">
          <TrayArrowDownIcon size={IconSize.md} color={theme.colors.accentStrong} />
          <Text variant="label" color="accentStrong">
            {DROP_COPY.hint}
          </Text>
        </View>
      ) : null}
    </DropTargetView>
  );
};

export default DropZone;
