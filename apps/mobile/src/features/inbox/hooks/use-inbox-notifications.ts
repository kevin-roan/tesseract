import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { router, usePathname, type Href } from "expo-router";

import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { verdictRoute } from "@/features/verdicts/utils/routes";

import { findPushSandbox } from "../api/push";
import { prepareNotifications, subscribeNotificationTaps } from "../notifications";
import { INBOX_ROUTE } from "../utils/constants";
import { parseNotificationData } from "../utils/notify";

export function useInboxNotifications(): void {
  const setActive = useSandboxStore((state) => state.setActive);
  const nav = useSandboxNavigation();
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
          if (data.verdictId) router.push(verdictRoute(data.verdictId));
          else if (data.artifactId) nav.files(data.artifactId);
          else if (pathRef.current !== INBOX_ROUTE) router.push(INBOX_ROUTE as Href);
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [nav, setActive]);
}
