import { useMemo, useRef } from "react";
import { useServerEvent } from "../../../app/connection";
import { ipc } from "../../../lib/ipc";
import { useWorkspaceProjects } from "../../projects/hooks/use-workspace";
import { projectNames } from "../model";
import { inboxNotification, InboxNotifier } from "../notify";

/** Native notifications for inbox items (Claude waiting on you, a run finished) while the window is not focused. */
export function useInboxDesktopNotifications(): void {
  const notifier = useRef(new InboxNotifier());
  const { projects } = useWorkspaceProjects();
  const names = useMemo(() => projectNames(projects), [projects]);
  useServerEvent("inbox.updated", (event) => {
    const item = event.item;
    if (!item || !notifier.current.shouldNotify(item) || document.hasFocus()) return;
    void ipc.app.notify(inboxNotification(item, names)).catch(() => undefined);
  });
}
