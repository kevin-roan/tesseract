import { useMemo } from "react";

import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";

import { DESKTOP_COPY, DESKTOP_ICONS } from "../utils/content";
import { desktopSubtitle } from "../utils/sources";
import { useDesktopStatus } from "./use-desktop-status";

/** The Machine tab's "Screens & windows" tile, or null while no host is paired with this computer. */
export function useDesktopEntry() {
  const { desktop: open } = useHostNavigation();
  const { status, host, client } = useDesktopStatus();
  const paired = host !== null;
  const subtitle = desktopSubtitle(status.data);
  const { refetch } = status;

  const tile = useMemo(
    () => (paired ? { id: "desktop", title: DESKTOP_COPY.entry, subtitle, icon: DESKTOP_ICONS.entry, onPress: open } : null),
    [paired, subtitle, open],
  );

  return {
    tile,
    refresh: () => {
      if (client) void refetch();
    },
  };
}
