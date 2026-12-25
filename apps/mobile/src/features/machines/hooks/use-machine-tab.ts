import { useMemo } from "react";
import { router, type Href } from "expo-router";
import {
  BrainIcon,
  ChartBarIcon,
  ClockCounterClockwiseIcon,
  DeviceMobileIcon,
  FilesIcon,
  GavelIcon,
  GearSixIcon,
  MonitorIcon,
  PaperPlaneTiltIcon,
  PlusIcon,
  SparkleIcon,
  TerminalIcon,
  type Icon,
} from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import { usePlanLimits } from "@/features/analytics/hooks/use-plan-limits";
import { BRAIN_COPY } from "@/features/brain/utils/content";
import { brainRoute } from "@/features/brain/utils/routes";
import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import { useDesktopEntry } from "@/features/remote-desktop/hooks/use-desktop-entry";
import { useProjectLabel } from "@/features/sandbox/hooks/use-project-names";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxProblems } from "@/features/sandbox/hooks/use-sandbox-problems";
import { useBuilds, useProcesses, useSandboxActivity, useSandboxStatus } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";
import { newestFirst } from "@/features/sandbox/utils/collections";
import { LIST_PREVIEW_LIMIT } from "@/features/sandbox/utils/constants";
import { canFixProcess } from "@/features/sandbox/utils/fix-prompt";
import { activityTitle, sandboxSubtitle } from "@/features/sandbox/utils/describe";
import { isActiveProcess } from "@/features/sandbox/utils/projects";
import { cpuGauge, storageGauge } from "@/features/sandbox/utils/resources";
import { useSendFile } from "@/features/taildrop";
import { useVerdictLists } from "@/features/verdicts/hooks/use-verdict-queries";
import { VERDICT_COPY } from "@/features/verdicts/utils/content";
import { VERDICTS_ROUTE } from "@/features/verdicts/utils/routes";

import { MACHINE_TAB_COPY } from "../utils/content";
import { useProcessSheet } from "./use-process-sheet";

type Entry = { id: string; title: string; subtitle?: string; icon: Icon; onPress: () => void };

export function useMachineTab() {
  const nav = useSandboxNavigation();
  const host = useHostNavigation();
  const status = useSandboxStatus();
  const processes = useProcesses();
  const projectName = useProjectLabel();
  const builds = useBuilds();
  const planLimits = usePlanLimits();
  const latest = useSandboxActivity()[0];
  const process = useProcessSheet();
  const problems = useSandboxProblems(status.error ?? process.stop.error);
  const { refreshing, refresh } = useSandboxRefresh();
  const runtime = status.data?.runtime;
  const activeVerdicts = useVerdictLists().active.length;
  const desktop = useDesktopEntry();
  const { available: canSendFile, subtitle: sendFileSubtitle, send: sendFile } = useSendFile();

  const gauges = useMemo(() => {
    if (!status.data) return [];
    const { cpu, memory, disk } = status.data.resources;
    return [
      { id: "cpu", label: "CPU", ...cpuGauge(cpu) },
      { id: "memory", label: "Memory", ...storageGauge(memory) },
      { id: "disk", label: "Disk", ...storageGauge(disk) },
    ];
  }, [status.data]);

  const entries = useMemo<Entry[]>(
    () => [
      { id: "files", title: MACHINE_TAB_COPY.files, icon: FilesIcon, onPress: () => nav.files() },
      { id: "terminals", title: MACHINE_TAB_COPY.terminals, icon: TerminalIcon, onPress: nav.terminals },
      { id: "verdicts", title: VERDICT_COPY.entry, subtitle: VERDICT_COPY.entryDetail(activeVerdicts), icon: GavelIcon, onPress: () => router.push(VERDICTS_ROUTE) },
      { id: "brain", title: BRAIN_COPY.title, subtitle: BRAIN_COPY.subtitle, icon: BrainIcon, onPress: () => router.push(brainRoute()) },
      { id: "analytics", title: MACHINE_TAB_COPY.analytics, icon: ChartBarIcon, onPress: () => router.push("/analytics" as Href) },
      { id: "activity", title: MACHINE_TAB_COPY.activity, subtitle: latest ? activityTitle(latest) : undefined, icon: ClockCounterClockwiseIcon, onPress: nav.activity },
      { id: "claude", title: MACHINE_TAB_COPY.claudeAccounts, icon: SparkleIcon, onPress: nav.claudeAccount },
      { id: "devices", title: MACHINE_TAB_COPY.devices, icon: DeviceMobileIcon, onPress: host.open },
      ...(desktop.tile ? [desktop.tile] : []),
      ...(canSendFile
        ? [{ id: "send-file", title: MACHINE_TAB_COPY.sendFile, subtitle: sendFileSubtitle, icon: PaperPlaneTiltIcon, onPress: () => sendFile() }]
        : []),
      ...(runtime === "sandbox" ? [{ id: "display", title: MACHINE_TAB_COPY.display, icon: MonitorIcon, onPress: nav.display }] : []),
    ],
    [nav, host.open, desktop.tile, runtime, latest, canSendFile, sendFileSubtitle, sendFile, activeVerdicts],
  );

  const actions = useMemo<HeaderAction[]>(
    () => [
      { id: "pair", icon: PlusIcon, label: MACHINE_TAB_COPY.addComputer, onPress: nav.pair },
      { id: "settings", icon: GearSixIcon, label: MACHINE_TAB_COPY.settings, onPress: () => router.push("/settings" as Href) },
    ],
    [nav],
  );

  return {
    nav,
    actions,
    problems: { ...problems, error: problems.error ?? process.error },
    subtitle: sandboxSubtitle(status.data),
    gauges,
    loading: status.isLoading,
    processes: (processes.data ?? []).filter(isActiveProcess),
    processesLoading: processes.isLoading,
    projectName,
    failed: newestFirst((processes.data ?? []).filter(canFixProcess), (item) => item.endedAt ?? item.startedAt, LIST_PREVIEW_LIMIT),
    openProcess: process.open,
    processSheet: process.sheet,
    stop: process.stop.stop,
    stoppingId: process.stop.stoppingId,
    builds: newestFirst(builds.data ?? [], (build) => build.createdAt, LIST_PREVIEW_LIMIT),
    planLimits,
    entries,
    retry: () => void status.refetch(),
    refreshing,
    refresh: () => {
      refresh();
      desktop.refresh();
    },
  };
}
