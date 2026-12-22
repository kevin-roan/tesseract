import { ShimmerProvider } from "react-native-fast-shimmer";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";

import QueryProvider from "@/providers/query-provider";

import AppBridges from "./app-bridges";
import { SHIMMER_DURATION_MS } from "./constants";
import { useWindowLaunch } from "./hooks/use-window-launch";
import styles from "./styles";
import type { FloatingWindowProps } from "./types";
import WindowChat from "./window-chat";

/** Root component of the Android window that floats over other apps; it runs next to, or without, the app itself. */
export default function FloatingWindowRoot(props: FloatingWindowProps) {
  const mainAlive = useWindowLaunch(props);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <QueryProvider>
          {mainAlive ? null : <AppBridges />}
          <ShimmerProvider duration={SHIMMER_DURATION_MS}>
            <WindowChat />
          </ShimmerProvider>
        </QueryProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
