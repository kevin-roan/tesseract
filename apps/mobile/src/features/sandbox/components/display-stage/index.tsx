import { useMemo, type ReactNode } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { StatusBar } from "expo-status-bar";
import type { EdgeInsets } from "react-native-safe-area-context";

import type { HeaderAction } from "@/components/ui/header";
import IconButton from "@/components/ui/icon-button";
import { useAppTheme } from "@/hooks/use-app-theme";
import { statusBarStyleFor } from "@/hooks/use-status-bar-style";

import StageBar, { type StageBarProps } from "../stage-bar";
import createStyles from "./styles";

export type DisplayStageProps = {
  children: ReactNode;
  toolbar: StageBarProps & { onLayout: (event: LayoutChangeEvent) => void };
  fullscreen: boolean;
  exitFullscreen: HeaderAction;
  safeArea: EdgeInsets;
};

/** Full-bleed stage under a flat bar; in full screen the surface fits the safe area with only a small exit button. */
const DisplayStage = ({ children, toolbar, fullscreen, exitFullscreen, safeArea }: DisplayStageProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, safeArea), [theme, safeArea]);
  const { onLayout, ...bar } = toolbar;
  const { icon, label, onPress } = exitFullscreen;

  return (
    <View style={styles.root}>
      <StatusBar hidden={fullscreen} style={statusBarStyleFor(theme.mode)} animated />
      <View style={[styles.surface, fullscreen && styles.immersive]}>{children}</View>
      {fullscreen ? (
        <View style={styles.exit}>
          <IconButton icon={icon} label={label} variant="filled" color="text" onPress={onPress} />
        </View>
      ) : (
        <View style={styles.bar} onLayout={onLayout}>
          <StageBar {...bar} />
        </View>
      )}
    </View>
  );
};

export default DisplayStage;
