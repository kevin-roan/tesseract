import { useCallback } from "react";

import { useDeviceSession } from "@/features/host-shell/hooks/use-device-session";
import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import type { HostDeviceKind } from "@/features/host-shell/types";
import { DEVICE_ASPECT, DEVICE_FLOAT_ICON } from "@/features/host-shell/utils/device-page";
import { usePageImmersiveSync, usePageInsetsSync } from "@/features/sandbox/hooks/use-page-insets-sync";

import type { FloatingScreenTarget } from "../types";
import { FLOATING_PAGE } from "../utils/constants";
import { screenCover } from "../utils/session";
import { useFloatingControls } from "./use-floating-controls";
import type { FloatingScreenState } from "./use-floating-screen";
import { usePictureAspect } from "./use-picture-aspect";

/** A floating emulator or simulator; touches always go to the device. */
export function useFloatingDevice({ sandboxId, source, name }: FloatingScreenTarget, kind: HostDeviceKind): FloatingScreenState {
  const nav = useHostNavigation();
  const serial = source || undefined;
  const { page, state, badge, hydrated, client } = useDeviceSession({ kind, serial, sandboxId, surface: "float" });
  const aspect = usePictureAspect(state, DEVICE_ASPECT);
  usePageInsetsSync(page.surfaceRef, page.connection, FLOATING_PAGE.insets);
  usePageImmersiveSync(page.surfaceRef, page.connection, FLOATING_PAGE.immersive);

  const openFull = useCallback(() => nav.screen({ kind, serial }), [nav, kind, serial]);
  const { open, minimize, restore, close, expand } = useFloatingControls(sandboxId, hydrated && client === null, openFull);

  return {
    page,
    aspect,
    icon: DEVICE_FLOAT_ICON,
    cover: screenCover({ page, ended: false, note: state?.reason ?? null, badge }),
    reconnect: page.reconnect,
    header: { name, badge, control: null, onExpand: expand, onMinimize: minimize, onClose: close },
    open,
    restore,
    close,
  };
}
