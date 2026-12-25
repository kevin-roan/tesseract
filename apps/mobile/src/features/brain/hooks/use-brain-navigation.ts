import { useMemo } from "react";
import { router, type Href } from "expo-router";

import { useFloatingHost } from "@/features/floating-chat/hooks/use-floating-host";
import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useSandboxScopeId } from "@/features/sandbox/hooks/sandbox-scope";
import { openMainApp } from "@/modules/tesseract-island";

import { brainChatRoute, brainContextRoute, brainLink, brainRoute, newBrainContextRoute } from "../utils/routes";

/** Brain screens open in the app: a floating chat steps aside for them. */
export function useBrainNavigation() {
  const scopeId = useSandboxScopeId();
  const host = useFloatingHost();
  const minimize = useFloatingChatStore((state) => state.minimize);

  return useMemo(() => {
    const scope = scopeId ? { on: scopeId } : {};
    const show = (route: Href, link: string) => {
      if (host === "window") return void openMainApp(link);
      if (host === "app") minimize();
      router.push(route);
    };
    return {
      list: () => show(brainRoute(scope), brainLink()),
      open: (id: string) => show(brainContextRoute(id, scope), brainLink(id)),
      create: () => router.push(newBrainContextRoute(scope)),
      replaceWith: (id: string) => router.replace(brainContextRoute(id, scope)),
      replaceWithList: () => router.replace(brainRoute(scope)),
      startChat: (context: { id: string; projectId: string | null }) => router.push(brainChatRoute(context, scope)),
      back: () => (router.canGoBack() ? router.back() : router.replace("/")),
    };
  }, [scopeId, host, minimize]);
}
