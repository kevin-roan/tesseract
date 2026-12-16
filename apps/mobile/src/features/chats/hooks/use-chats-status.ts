import { useCallback, useMemo } from "react";
import { router, type Href } from "expo-router";

import { useActiveBuild } from "@/features/home/hooks/use-active-build";
import { useSandboxUnreachable } from "@/features/home/hooks/use-sandbox-unreachable";
import { homeStatus } from "@/features/home/utils/status";
import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { INBOX_ROUTE } from "@/features/inbox/utils/constants";
import { attentionTitle } from "@/features/inbox/utils/group";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";

/** The one thing worth interrupting for above the composer: offline, Claude waiting, or a build at work. */
export function useChatsStatus() {
  const nav = useSandboxNavigation();
  const inbox = useInbox();
  const unreachable = useSandboxUnreachable();
  const build = useActiveBuild();
  const { sandboxHub } = nav;
  const openInbox = useCallback(() => router.push(INBOX_ROUTE as Href), []);
  const attention = attentionTitle(inbox.data?.attentionCount ?? 0);

  return useMemo(
    () => homeStatus({ offline: unreachable ? { view: sandboxHub } : null, attention, openInbox, build }),
    [unreachable, sandboxHub, attention, openInbox, build],
  );
}
