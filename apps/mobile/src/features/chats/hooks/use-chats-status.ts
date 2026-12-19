import { useCallback, useMemo } from "react";
import { router, type Href } from "expo-router";

import { useActiveBuild } from "@/features/home/hooks/use-active-build";
import { homeStatus } from "@/features/home/utils/status";
import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { INBOX_ROUTE } from "@/features/inbox/utils/constants";
import { attentionTitle } from "@/features/inbox/utils/group";

/** The one thing worth interrupting for above the composer: Claude waiting, or a build at work. The connection island covers being offline. */
export function useChatsStatus() {
  const inbox = useInbox();
  const build = useActiveBuild();
  const openInbox = useCallback(() => router.push(INBOX_ROUTE as Href), []);
  const attention = attentionTitle(inbox.data?.attentionCount ?? 0);

  return useMemo(() => homeStatus({ attention, openInbox, build }), [attention, openInbox, build]);
}
