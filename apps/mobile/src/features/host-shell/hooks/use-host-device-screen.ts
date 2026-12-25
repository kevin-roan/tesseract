import { useCallback, useEffect, useMemo, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { HeaderAction } from "@/components/ui/header";
import { useFullscreen } from "@/features/sandbox/hooks/use-fullscreen";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";
import { usePageKeyboard } from "@/features/sandbox/hooks/use-page-keyboard";
import { DISPLAY_ACTIONS, PAGE_ACTIONS } from "@/features/sandbox/utils/actions";
import { displayInsets } from "@/features/sandbox/utils/display";
import { useRotationToggle } from "@/hooks/use-orientation-lock";

import type { HostDeviceKind } from "../types";
import { androidScreenName } from "../utils/android";
import { HOST_SCREEN } from "../utils/content";
import { DEVICE_ACTIONS, DEVICE_TOOLBARS } from "../utils/device-page";
import { iosScreenName } from "../utils/ios";
import { useDeviceFloat } from "./use-device-float";
import { useDeviceSession } from "./use-device-session";
import { useHostAndroidStatus } from "./use-host-android-status";
import { useHostIosStatus } from "./use-host-ios-status";
import { useHostNavigation } from "./use-host-navigation";

export function useHostDeviceScreen(kind: HostDeviceKind) {
  const nav = useHostNavigation();
  const { serial } = useLocalSearchParams<{ serial?: string }>();
  const session = useDeviceSession({ kind, serial, surface: "screen" });
  const { page, state, takesCommands, connected, send, host, hydrated, client } = session;
  const { status: android } = useHostAndroidStatus(client !== null && kind === "android");
  const { status: ios } = useHostIosStatus(client !== null && kind === "ios");
  const float = useDeviceFloat(kind, serial);

  const { pairForScreen, back } = nav;
  useEffect(() => {
    if (hydrated && !client) pairForScreen({ kind, serial });
  }, [hydrated, client, pairForScreen, kind, serial]);

  const live = takesCommands && connected;
  const showKeyboard = useCallback((open: boolean) => send({ kind: "keyboard", open }), [send]);
  const keyboard = usePageKeyboard(showKeyboard, live);

  const safeArea = useSafeAreaInsets();
  const rotation = useRotationToggle();
  const { fullscreen, enter: enterFullscreen, exit: exitFullscreen } = useFullscreen();
  const [barBottom, setBarBottom] = useState(0);
  const safeBottom = takesCommands ? 0 : safeArea.bottom;
  const insets = useMemo(() => displayInsets({ barBottom, safeBottom, fullscreen }), [barBottom, safeBottom, fullscreen]);
  usePageInsetsSync(page.surfaceRef, page.connection, insets);
  usePageImmersiveSync(page.surfaceRef, page.connection, fullscreen);

  const onBarLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setBarBottom(y + height);
  }, []);

  const title = session.title ?? HOST_SCREEN.title;
  const name = (kind === "android" ? androidScreenName(android.data, serial) : iosScreenName(ios.data, serial)) ?? state?.deviceName ?? undefined;

  const floatAway = () => {
    float(name ?? title);
    back();
  };

  const barActions: HeaderAction[] = [
    ...(rotation.supported ? [{ ...DISPLAY_ACTIONS.rotate, onPress: rotation.toggle, active: rotation.landscape }] : []),
    { ...DISPLAY_ACTIONS.fullscreen, onPress: enterFullscreen },
    { ...DEVICE_ACTIONS.float, disabled: client === null, onPress: floatAway },
    { ...PAGE_ACTIONS.reconnect, onPress: page.reconnect },
  ];

  const { keys, rotates } = DEVICE_TOOLBARS[kind];
  const keyboardAction: HeaderAction = { ...DEVICE_ACTIONS.keyboard, active: keyboard.open, disabled: !live, onPress: keyboard.toggle };
  const toolActions: HeaderAction[] = [
    ...keys.map(({ key, ...action }) => ({ ...action, disabled: !live, onPress: () => send({ kind: "key", key }) })),
    keyboardAction,
    ...(rotates ? [{ ...DEVICE_ACTIONS.rotate, disabled: !live, onPress: () => send({ kind: "rotate" }) }] : []),
  ];

  return {
    nav,
    page,
    barActions,
    toolActions,
    showToolbar: takesCommands && !fullscreen,
    keyboard,
    fullscreenActions: [...(takesCommands ? [keyboardAction] : []), { ...DISPLAY_ACTIONS.exitFullscreen, onPress: exitFullscreen }],
    fullscreen,
    safeArea,
    onBarLayout,
    title,
    subtitle: [name, host?.name].filter(Boolean).join(" · ") || undefined,
    badge: session.badge,
  };
}

export type HostDeviceScreenState = ReturnType<typeof useHostDeviceScreen>;
