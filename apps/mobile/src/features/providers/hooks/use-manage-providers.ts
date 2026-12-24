import { useMemo } from "react";

import { useFloatingHost } from "@/features/floating-chat/hooks/use-floating-host";
import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

/** Opens the Providers settings from a composer; null in the floating window over other apps, which has no screens. */
export function useManageProviders(): (() => void) | null {
  const nav = useSandboxNavigation();
  const host = useFloatingHost();
  const minimize = useFloatingChatStore((state) => state.minimize);
  return useMemo(() => {
    if (host === "window") return null;
    return () => {
      if (host === "app") minimize();
      nav.providers();
    };
  }, [host, minimize, nav]);
}
