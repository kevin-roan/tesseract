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
  /** Buttons left over the surface in full screen, the exit one last. */
  fullscreenActions: readonly HeaderAction[];
  safeArea: EdgeInsets;
};

/** Full-bleed stage under a flat bar; in full screen the surface fits the safe area with only a few small buttons. */
const DisplayStage = ({ children, toolbar, fullscreen, fullscreenActions, safeArea }: DisplayStageProps) => {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, safeArea), [theme, safeArea]);
  const { onLayout, ...bar } = toolbar;

  return (
    <View style={styles.root}>
      <StatusBar hidden={fullscreen} style={statusBarStyleFor(theme.mode)} animated />
      <View style={[styles.surface, fullscreen && styles.immersive]}>{children}</View>
      {fullscreen ? (
        <View style={styles.floating}>
          {fullscreenActions.map(({ id, ...action }) => (
            <IconButton key={id} {...action} variant="filled" color="text" testID={`stage-${id}`} />
          ))}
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
