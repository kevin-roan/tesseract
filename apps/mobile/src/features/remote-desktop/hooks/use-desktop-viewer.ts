import { useCallback, useEffect, useMemo, useState } from "react";
import { Platform, type LayoutChangeEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { DesktopPointerMode } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import { useFullscreen } from "@/features/sandbox/hooks/use-fullscreen";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";
import { DISPLAY_ACTIONS, PAGE_ACTIONS } from "@/features/sandbox/utils/actions";
import { displayInsets } from "@/features/sandbox/utils/display";
import { useKeyboardHeight } from "@/hooks/use-keyboard-height";
import { useRotationToggle } from "@/hooks/use-orientation-lock";

import { DESKTOP_ACTIONS, DESKTOP_ICONS, DESKTOP_VIEW_COPY } from "../utils/content";
import { networkQuality, nextPointerMode, statsLine } from "../utils/view";
import { useDesktopFloat } from "./use-desktop-float";
import { useDesktopKeyboard } from "./use-desktop-keyboard";
import { useDesktopSession } from "./use-desktop-session";
import { useSessionClock } from "./use-session-clock";

export function useDesktopViewer(source: string, viewOnly: boolean) {
  const nav = useHostNavigation();
  const session = useDesktopSession({ source, viewOnly, surface: "screen" });
  const { page, state, streaming, ended, controlling, send, reconnect, status, host, hydrated, client, publisher } = session;
  const { surfaceRef } = page;
  const { float } = useDesktopFloat(source);

  const { pairForDesktop } = nav;
  useEffect(() => {
    if (hydrated && !client) pairForDesktop();
  }, [hydrated, client, pairForDesktop]);

  const [pointerMode, setPointerMode] = useState<DesktopPointerMode>("touch");
  useEffect(() => {
    if (streaming) send({ kind: "pointer-mode", mode: pointerMode });
  }, [streaming, pointerMode, send]);

  const keyboard = useDesktopKeyboard(send, controlling, publisher?.platform ?? null);
  const keyboardHeight = useKeyboardHeight();

  const safeArea = useSafeAreaInsets();
  const rotation = useRotationToggle(true);
  const { fullscreen, enter: enterFullscreen, exit: exitFullscreen } = useFullscreen();
  const [barBottom, setBarBottom] = useState(0);
  const insets = useMemo(() => displayInsets({ barBottom, safeBottom: 0, fullscreen }), [barBottom, fullscreen]);
  usePageInsetsSync(surfaceRef, page.connection, insets);
  usePageImmersiveSync(surfaceRef, page.connection, fullscreen);

  const onBarLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setBarBottom(y + height);
  }, []);

  const deviceName = state?.deviceName ?? publisher?.deviceName ?? host?.name;
  const title = state?.sourceName ?? status.data?.sources.find((item) => item.id === source)?.name ?? DESKTOP_VIEW_COPY.title;

  const { back } = nav;
  const canFloat = client !== null && source !== "";
  const floatAway = useCallback(() => {
    float(title);
    back();
  }, [float, title, back]);

  const barActions = useMemo<HeaderAction[]>(
    () => [
      ...(rotation.supported ? [{ ...DISPLAY_ACTIONS.rotate, onPress: rotation.toggle, active: rotation.landscape }] : []),
      { ...DISPLAY_ACTIONS.fullscreen, onPress: enterFullscreen },
      { ...DESKTOP_ACTIONS.float, disabled: !canFloat, onPress: floatAway },
      { ...PAGE_ACTIONS.reconnect, onPress: reconnect },
    ],
    [rotation.supported, rotation.toggle, rotation.landscape, enterFullscreen, canFloat, floatAway, reconnect],
  );

  const pointerLabel = DESKTOP_VIEW_COPY.pointer[pointerMode];
  const toolActions: HeaderAction[] = [
    {
      id: "pointer-mode",
      icon: DESKTOP_ICONS.pointer[pointerMode],
      label: DESKTOP_VIEW_COPY.pointerLabel(pointerLabel),
      disabled: !controlling,
      onPress: () => setPointerMode(nextPointerMode),
    },
    { ...DESKTOP_ACTIONS.keyboard, active: keyboard.open, disabled: !controlling, onPress: keyboard.toggle },
    { ...DESKTOP_ACTIONS.disconnect, onPress: nav.back },
  ];

  const elapsed = useSessionClock(streaming, ended);

  return {
    page,
    title,
    subtitle: [elapsed, deviceName].filter(Boolean).join(" · ") || undefined,
    badge: session.badge,
    quality: streaming ? networkQuality(state?.stats ?? null) : null,
    barActions,
    onBarLayout,
    onBack: nav.back,
    fullscreen,
    exitFullscreenAction: { ...DISPLAY_ACTIONS.exitFullscreen, onPress: exitFullscreen },
    safeArea,
    keyboardInset: Math.max(0, keyboardHeight - (fullscreen ? safeArea.bottom : 0)),
    keyBarInset: Platform.OS === "ios" && keyboardHeight === 0 && !fullscreen ? safeArea.bottom : 0,
    keyboard,
    showToolbar: !fullscreen || ended || page.error !== null,
    toolbar: {
      control: session.control,
      onControl: session.setAccess,
      note: session.note ?? (streaming ? statsLine(state?.stats ?? null) : null),
      onRetry: ended || page.error ? reconnect : null,
      actions: toolActions,
    },
  };
}

export type DesktopViewerState = ReturnType<typeof useDesktopViewer>;
