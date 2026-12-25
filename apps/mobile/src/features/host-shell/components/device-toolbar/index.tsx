import { useMemo } from "react";
import { View } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";

import type { HeaderAction } from "@/components/ui/header";
import IconButton from "@/components/ui/icon-button";
import { useAppTheme } from "@/hooks/use-app-theme";

import createStyles from "./styles";

export type DeviceToolbarProps = {
  actions: readonly HeaderAction[];
  safeArea: EdgeInsets;
  /** Sits on the phone keyboard, which already covers the home indicator. */
  raised: boolean;
};

const DeviceToolbar = ({ actions, safeArea, raised }: DeviceToolbarProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, safeArea, raised), [theme, safeArea, raised]);
  return (
    <View style={styles.bar} testID="device-toolbar">
      {actions.map(({ id, ...action }) => (
        <IconButton key={id} {...action} testID={`device-${id}`} />
      ))}
    </View>
  );
};

export default DeviceToolbar;
