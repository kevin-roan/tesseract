import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { router, usePathname, type Href } from "expo-router";

import { useChatNavigation } from "@/features/chats/hooks/use-chat-navigation";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { verdictRoute } from "@/features/verdicts/utils/routes";

import { findPushSandbox } from "../api/push";
import { prepareNotifications, subscribeNotificationTaps } from "../notifications";
import { INBOX_ROUTE } from "../utils/constants";
import { inboxTarget, type InboxTarget } from "../utils/group";
import { parseNotificationData } from "../utils/notify";

/** The screen a target opens, so a tap does not stack a second copy of the one already showing. */
const targetPath = (target: InboxTarget): string | null => {
  if (target.kind === "agentRun") return `/sandbox/agent/${target.id}`;
  if (target.kind === "terminal") return `/sandbox/terminal/${target.id}`;
  if (target.kind === "chat") return `/chats/${target.id}`;
  return null;
};

export function useInboxNotifications(): void {
  const setActive = useSandboxStore((state) => state.setActive);
  const nav = useSandboxNavigation();
  const { resume } = useChatNavigation();
  const pathname = usePathname();
  const pathRef = useRef(pathname);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    prepareNotifications();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    const unsubscribe = subscribeNotificationTaps((raw) => {
      const data = parseNotificationData(raw);
      if (!data) return;
      void findPushSandbox(data.sandboxId)
        .catch(() => null)
        .then((target) => {
          if (!active) return;
          if (target && target !== useSandboxStore.getState().activeId) setActive(target);
          const destination = inboxTarget(data);
          if (!destination) {
            if (pathRef.current !== INBOX_ROUTE) router.push(INBOX_ROUTE as Href);
          } else if (targetPath(destination) === pathRef.current) return;
          else if (destination.kind === "verdict") router.push(verdictRoute(destination.id));
          else if (destination.kind === "file") nav.files(destination.id);
          else if (destination.kind === "agentRun") nav.agentRun(destination.id);
          else if (destination.kind === "terminal") nav.terminal(destination.id);
          else if (destination.kind === "chat") resume(destination.id);
          else nav.project(destination.id);
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [nav, resume, setActive]);
}
