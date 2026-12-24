import { useCallback, useMemo, useState } from "react";
import { SparkleIcon, TerminalIcon } from "phosphor-react-native";
import type { TerminalInfo, TerminalKind } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useCloseTerminal } from "@/features/sandbox/hooks/use-sandbox-mutations";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxProblems } from "@/features/sandbox/hooks/use-sandbox-problems";
import { useProjects, useTerminals } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { confirm } from "@/lib/confirm";

import { TERMINALS_COPY } from "../utils/content";
import { ALL_TERMINALS, filterTerminals, launchFilter, terminalFilters } from "../utils/filters";

export function useTerminalsScreen() {
  const nav = useSandboxNavigation();
  const terminals = useTerminals();
  const closeTerminal = useCloseTerminal();
  const projects = useProjects();
  const projectName = useProjectLabel();
  const [picked, setPicked] = useState(ALL_TERMINALS);
  const [choosing, setChoosing] = useState(false);
  const [kind, setKind] = useState<TerminalKind>("shell");
  const problems = useSandboxProblems(terminals.error ?? closeTerminal.error);
  const { refreshing, refresh } = useSandboxRefresh();

  const all = useMemo(() => terminals.data ?? [], [terminals.data]);
  const filters = useMemo(() => terminalFilters(all, projectName), [all, projectName]);
  const filter = filters.some(({ value }) => value === picked) ? picked : ALL_TERMINALS;
  const shown = filterTerminals(all, filter);
  const hasProjects = (projects.data?.length ?? 0) > 0;

  const launch = useCallback(
    (next: TerminalKind) => {
      const projectId = launchFilter(filter);
      if (projectId || !hasProjects) nav.newTerminal({ kind: next, projectId });
      else {
        setKind(next);
        setChoosing(true);
      }
    },
    [filter, hasProjects, nav],
  );

  const launchItems = useMemo(
    () =>
      [{ id: "", name: TERMINALS_COPY.noProject }, ...(projects.data ?? [])].map(({ id, name }) => ({
        id: id || ALL_TERMINALS,
        label: name,
        onPress: () => nav.newTerminal({ kind, projectId: id || undefined }),
      })),
    [projects.data, nav, kind],
  );

  const actions = useMemo<HeaderAction[]>(
    () => [
      { id: "new-claude", icon: SparkleIcon, label: TERMINALS_COPY.claude, onPress: () => launch("claude") },
      { id: "new-shell", icon: TerminalIcon, label: TERMINALS_COPY.shell, onPress: () => launch("shell") },
    ],
    [launch],
  );

  const { mutate } = closeTerminal;
  const close = useCallback(
    async (terminal: TerminalInfo) => {
      const confirmed = await confirm({
        title: TERMINALS_COPY.closeTitle,
        message: TERMINALS_COPY.closeMessage,
        confirmLabel: TERMINALS_COPY.closeConfirm,
        destructive: true,
      });
      if (confirmed) mutate(terminal.id);
    },
    [mutate],
  );

  return {
    nav,
    actions,
    filters,
    filter,
    setFilter: setPicked,
    launcher: { visible: choosing, items: launchItems, onClose: () => setChoosing(false) },
    problems,
    running: shown.filter(({ state }) => state === "running"),
    ended: shown.filter(({ state }) => state !== "running"),
    loading: terminals.isLoading,
    retry: () => void terminals.refetch(),
    close: (terminal: TerminalInfo) => void close(terminal),
    closingId: closeTerminal.isPending ? closeTerminal.variables : null,
    projectName,
    refreshing,
    refresh,
  };
}
