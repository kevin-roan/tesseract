import { useCallback, useMemo, useRef, useState } from "react";

import { useSandboxLink } from "@/features/sandbox/hooks/use-sandbox-events";
import { useRemoveSandbox } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxStatus } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxRename } from "@/features/sandbox/hooks/use-sandbox-rename";
import { selectActiveSandbox, useSandboxStore } from "@/features/sandbox/store/sandbox-store";
import { linkLabel, linkTone } from "@/features/sandbox/utils/states";
import { confirm } from "@/lib/confirm";

import { selectWorkspaceIds, useHostStore } from "@/features/host-shell/store/host-store";

import { MACHINE_COPY } from "../utils/content";
import { machineItems, switcherBadge } from "../utils/machines";
import { groupOf, machineGroups } from "../utils/runtime-mode";

/** The active machine and the sheets that switch, add, rename and remove machines. A sheet opens only once the one before it is gone. */
export function useMachineSwitcher() {
  const nav = useSandboxNavigation();
  const machines = useSandboxStore((state) => state.sandboxes);
  const active = useSandboxStore(selectActiveSandbox);
  const setActive = useSandboxStore((state) => state.setActive);
  const workspaces = useHostStore(selectWorkspaceIds);
  const groups = useMemo(() => machineGroups(machines.map(({ id }) => id), workspaces), [machines, workspaces]);
  const runtime = useSandboxStatus().data?.runtime;
  const link = useSandboxLink();
  const rename = useSandboxRename();
  const { mutateAsync: removeMachine } = useRemoveSandbox();
  const [open, setOpen] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const pending = useRef<(() => void) | null>(null);

  const closeThen = useCallback((action: () => void) => {
    pending.current = action;
    setOpen(false);
  }, []);

  const onDismissed = useCallback(() => {
    const action = pending.current;
    pending.current = null;
    action?.();
  }, []);

  const target = machines.find(({ id }) => id === menuFor) ?? null;

  const remove = useCallback(async () => {
    if (!target) return;
    const confirmed = await confirm({
      title: MACHINE_COPY.removeTitle(target.name),
      message: MACHINE_COPY.removeMessage,
      confirmLabel: MACHINE_COPY.remove,
      destructive: true,
    });
    if (!confirmed) return;
    for (const id of groupOf(groups, target.id)?.memberIds ?? [target.id]) await removeMachine(id).catch(() => undefined);
  }, [target, groups, removeMachine]);

  const select = useCallback(
    (id: string) => {
      if (active && groupOf(groups, id)?.memberIds.includes(active.id)) return;
      setActive(id);
    },
    [active, groups, setActive],
  );

  const items = useMemo(
    () => machineItems(machines, active?.id ?? null, link, runtime, workspaces),
    [machines, active, link, runtime, workspaces],
  );

  return {
    name: machines.find(({ id }) => id === groupOf(groups, active?.id ?? null)?.id)?.name ?? active?.name ?? "",
    tone: linkTone(link),
    statusLabel: linkLabel(link),
    connecting: link === "connecting",
    badge: switcherBadge(runtime),
    openSheet: () => setOpen(true),
    sheet: {
      visible: open,
      machines: items,
      onClose: () => setOpen(false),
      onDismissed,
      onAdd: () => closeThen(nav.pair),
      onSelect: (id: string) => closeThen(() => select(id)),
      onMore: (id: string) =>
        closeThen(() => {
          setMenuFor(id);
          setMenuVisible(true);
        }),
    },
    menu: {
      visible: menuVisible,
      title: target?.name,
      onClose: () => setMenuVisible(false),
      items: [
        { id: "rename", label: MACHINE_COPY.rename, onPress: () => target && rename.open(target) },
        { id: "remove", label: MACHINE_COPY.remove, destructive: true, onPress: () => void remove() },
      ],
    },
    rename: rename.sheet,
  };
}
