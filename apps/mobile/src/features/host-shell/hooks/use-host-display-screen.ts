import { useCallback, useEffect, useMemo, useState } from "react";
import { type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { HeaderAction } from "@/components/ui/header";
import { useFullscreen } from "@/features/sandbox/hooks/use-fullscreen";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";
import { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import { DISPLAY_ACTIONS, PAGE_ACTIONS } from "@/features/sandbox/utils/actions";
import { displayInsets } from "@/features/sandbox/utils/display";
import { pageTone, stateLabel } from "@/features/sandbox/utils/states";
import { originOf } from "@/lib/url";

import { hostKeys } from "../api/query-keys";
import { useHostSessionStore } from "../store/host-session-store";
import { hostDisplayPageUrl, HOST_DISPLAY_COPY } from "../utils/display";
import { isSessionLost } from "../utils/errors";
import { useHostClient } from "./use-host-client";
import { useHostNavigation } from "./use-host-navigation";

export function useHostDisplayScreen() {
  const nav = useHostNavigation();
  const { host, hydrated, session, sessionClient } = useHostClient();
  const clear = useHostSessionStore((state) => state.clear);

  const target = useMemo(
    () => ({
      key: host && session ? hostKeys.display(host.baseUrl, session.session) : hostKeys.root,
      client: sessionClient,
      origin: host ? originOf(host.baseUrl) : null,
    }),
    [host, session, sessionClient],
  );
  const page = useWebPageSession("vnc", "host-display", hostDisplayPageUrl, sessionClient !== null, undefined, target);

  useEffect(() => {
    if (isSessionLost(page.error)) clear();
  }, [page.error, clear]);

  const { lockScreen } = nav;
  useEffect(() => {
    if (hydrated && !session) lockScreen();
  }, [hydrated, session, lockScreen]);

  const safeArea = useSafeAreaInsets();
  const { fullscreen, enter: enterFullscreen, exit: exitFullscreen } = useFullscreen();
  const [barBottom, setBarBottom] = useState(0);
  const insets = useMemo(() => displayInsets({ barBottom, safeBottom: safeArea.bottom, fullscreen }), [barBottom, safeArea.bottom, fullscreen]);
  usePageInsetsSync(page.surfaceRef, page.connection, insets);
  usePageImmersiveSync(page.surfaceRef, page.connection, fullscreen);

  const onBarLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setBarBottom(y + height);
  }, []);

  const { reconnect } = page;
  const barActions = useMemo<HeaderAction[]>(
    () => [
      { ...DISPLAY_ACTIONS.fullscreen, onPress: enterFullscreen },
      { ...PAGE_ACTIONS.reconnect, onPress: reconnect },
    ],
    [enterFullscreen, reconnect],
  );

  return {
    nav,
    page,
    barActions,
    exitFullscreenAction: { ...DISPLAY_ACTIONS.exitFullscreen, onPress: exitFullscreen },
    fullscreen,
    safeArea,
    onBarLayout,
    title: HOST_DISPLAY_COPY.title,
    subtitle: host?.name,
    badge: { label: stateLabel(page.connection), tone: pageTone(page.connection) },
  };
}
