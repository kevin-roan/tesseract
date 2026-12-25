import { useCallback, useEffect } from "react";
import type { Icon } from "phosphor-react-native";

import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import { useDesktopSession, type DesktopSession } from "@/features/remote-desktop/hooks/use-desktop-session";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";

import type { ScreenHeaderProps } from "../components/screen-header";
import type { FloatingScreenTarget, ScreenCover } from "../types";
import { FLOATING_PAGE, FLOATING_POINTER_MODE } from "../utils/constants";
import { FLOATING_SCREEN_ICONS } from "../utils/content";
import { screenCover } from "../utils/session";
import { useFloatingControls } from "./use-floating-controls";
import { usePictureAspect } from "./use-picture-aspect";

export type FloatingScreenState = {
  page: Omit<DesktopSession["page"], "exitCode">;
  aspect: number;
  icon: Icon;
  cover: ScreenCover | null;
  reconnect: () => void;
  header: ScreenHeaderProps;
  open: boolean;
  restore: () => void;
  close: () => void;
};

/** The floating session: starts with the access it was floated with, and is gone once its computer is unpaired. */
export function useFloatingScreen({ sandboxId, source, name, control: startsControlling }: FloatingScreenTarget): FloatingScreenState {
  const nav = useHostNavigation();
  const session = useDesktopSession({ source, viewOnly: !startsControlling, sandboxId, surface: "float" });
  const { page, state, streaming, control, controlling, setAccess, badge, send } = session;
  const aspect = usePictureAspect(state);
  usePageInsetsSync(page.surfaceRef, page.connection, FLOATING_PAGE.insets);
  usePageImmersiveSync(page.surfaceRef, page.connection, FLOATING_PAGE.immersive);

  useEffect(() => {
    if (streaming) send({ kind: "pointer-mode", mode: FLOATING_POINTER_MODE });
  }, [streaming, send]);

  const openFull = useCallback(() => nav.desktopView(source, !controlling), [nav, source, controlling]);
  const { open, minimize, restore, close, expand } = useFloatingControls(sandboxId, session.hydrated && session.client === null, openFull);

  return {
    page,
    aspect,
    icon: FLOATING_SCREEN_ICONS.bubble,
    cover: screenCover(session),
    reconnect: session.reconnect,
    header: {
      name: state?.sourceName ?? name,
      badge,
      control,
      onToggleAccess: () => setAccess(control.value === "control" ? "view" : "control"),
      onExpand: expand,
      onMinimize: minimize,
      onClose: close,
    },
    open,
    restore,
    close,
  };
}
