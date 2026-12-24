import { useCallback, useEffect } from "react";

import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import { useDesktopSession } from "@/features/remote-desktop/hooks/use-desktop-session";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { useFloatingScreenStore } from "../store/floating-screen-store";
import type { FloatingScreenTarget } from "../types";
import { FLOATING_PAGE, FLOATING_POINTER_MODE } from "../utils/constants";
import { screenCover } from "../utils/session";
import { usePictureAspect } from "./use-picture-aspect";

/** The floating session: starts with the access it was floated with, and is gone once its computer is unpaired. */
export function useFloatingScreen({ sandboxId, source, name, control: startsControlling }: FloatingScreenTarget) {
  const nav = useHostNavigation();
  const open = useFloatingScreenStore((state) => state.open);
  const minimize = useFloatingScreenStore((state) => state.minimize);
  const restore = useFloatingScreenStore((state) => state.restore);
  const close = useFloatingScreenStore((state) => state.close);

  const session = useDesktopSession({ source, viewOnly: !startsControlling, sandboxId, surface: "float" });
  const { page, state, streaming, control, controlling, setAccess, badge, send } = session;
  const aspect = usePictureAspect(state);
  usePageInsetsSync(page.surfaceRef, page.connection, FLOATING_PAGE.insets);
  usePageImmersiveSync(page.surfaceRef, page.connection, FLOATING_PAGE.immersive);

  useEffect(() => {
    if (streaming) send({ kind: "pointer-mode", mode: FLOATING_POINTER_MODE });
  }, [streaming, send]);

  const unpaired = session.hydrated && session.client === null;
  useEffect(() => {
    if (unpaired) close();
  }, [unpaired, close]);

  const expand = useCallback(() => {
    const { activeId, setActive } = useSandboxStore.getState();
    close();
    if (activeId !== sandboxId) setActive(sandboxId);
    nav.desktopView(source, !controlling);
  }, [close, nav, sandboxId, source, controlling]);

  return {
    page,
    aspect,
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
