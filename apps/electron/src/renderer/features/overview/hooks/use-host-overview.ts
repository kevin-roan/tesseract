import { useMemo } from "react";
import { useConnection, useConnectionActions, useConnectionView } from "../../../app/connection";
import { useNavigateTo, usePreferencesRoute } from "../../../app/navigation";
import { useDirectPairing } from "../../../pages/preferences/host-shell/use-direct-pairing";
import { useClaudeHost } from "../../../pages/preferences/claude/use-claude-host";
import { useSidebarProjects } from "../../../shell/hooks/use-sidebar-projects";
import { openShellDialog } from "../../../shell/hooks/use-shell-dialogs";
import { nowSeconds } from "../../agents/format";
import { useHostTailnetState } from "../../account/hooks/use-host-tailnet";
import { INBOX_TARGET, type CountTarget } from "../constants";
import { claudeRows, controllerRows, deviceRows, recentItems } from "../host-model";
import { attentionNotice, resourceItems } from "../model";
import { usePairedDevices } from "./use-paired-devices";
import { usePlanLimits } from "./use-plan-limits";

export function useHostOverview() {
  const state = useConnection();
  const view = useConnectionView();
  const actions = useConnectionActions();
  const navigate = useNavigateTo();
  const { openPreferences } = usePreferencesRoute();
  const direct = useDirectPairing(true);
  const tailnet = useHostTailnetState();
  const devices = usePairedDevices();
  const claude = useClaudeHost();
  const limits = usePlanLimits();
  const sidebar = useSidebarProjects();
  const status = state.sandbox;

  return {
    badge: { label: view.label, tone: view.tone },
    notice: attentionNotice(state.inbox),
    controller: controllerRows(view.label, direct, tailnet),
    resources: useMemo(() => (status ? resourceItems(status) : null), [status]),
    planLimits: limits.accounts,
    devices: devices.data ? deviceRows(devices.data, nowSeconds()) : null,
    devicesLoading: devices.isPending && devices.fetchStatus !== "idle",
    devicesFailed: devices.isError,
    claude: claude.accounts ? claudeRows(claude.accounts) : null,
    recent: useMemo(() => recentItems(sidebar.items, sidebar.projects), [sidebar.items, sidebar.projects]),
    refresh: () => {
      actions.refresh();
      void devices.refetch();
      void claude.refetch();
      void limits.refetch();
    },
    pair: () => openShellDialog("pair"),
    manageClaude: () => openPreferences("claude"),
    openTarget: (target: CountTarget) => navigate(target.page, target.params),
    openInbox: () => navigate(INBOX_TARGET.page),
  };
}

export type HostOverviewModel = ReturnType<typeof useHostOverview>;
