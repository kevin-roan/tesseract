import { useCallback, useEffect, useMemo, useState } from "react";
import { useIsFocused } from "expo-router";
import { isApiError } from "@tesseract/client";
import type { DesktopSource } from "@tesseract/protocol";

import { selectFloats, useFloatingScreenStore } from "@/features/floating-screen/store/floating-screen-store";
import { useHostNavigation } from "@/features/host-shell/hooks/use-host-navigation";
import { describeHostError } from "@/features/host-shell/utils/errors";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import type { DesktopAccess, DesktopNotice } from "../types";
import { DESKTOP_COPY, DESKTOP_POLL_MS } from "../utils/content";
import { canOpenSources, desktopNotices, groupSources, policyFootnote, windowsListed } from "../utils/sources";
import { useDesktopStatus } from "./use-desktop-status";

const problemOf = (error: Error | null): DesktopNotice | null => {
  if (!error) return null;
  if (isApiError(error, "not_found")) return { id: "outdated", tone: "warning", title: DESKTOP_COPY.outdatedTitle, message: DESKTOP_COPY.outdated };
  return { id: "error", tone: "danger", message: describeHostError(error) };
};

export function useDesktopSources() {
  const nav = useHostNavigation();
  const focused = useIsFocused();
  const { status, host, hydrated, client } = useDesktopStatus(focused, DESKTOP_POLL_MS);
  const [picked, setPicked] = useState<DesktopAccess>("control");
  const [refreshing, setRefreshing] = useState(false);
  const [thumbnailVersion, setThumbnailVersion] = useState(() => Date.now());

  const { pairForDesktop, desktopView } = nav;
  useEffect(() => {
    if (focused && hydrated && !client) pairForDesktop();
  }, [focused, hydrated, client, pairForDesktop]);

  const { refetch } = status;
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await refetch();
    setThumbnailVersion(Date.now());
    setRefreshing(false);
  }, [refetch]);

  const open = useCallback(
    (source: DesktopSource, viewOnly: boolean) => {
      const floating = useFloatingScreenStore.getState();
      if (selectFloats(useSandboxStore.getState().activeId, source.id)(floating)) floating.close();
      desktopView(source.id, viewOnly);
    },
    [desktopView],
  );

  const data = status.data;
  const canOpen = canOpenSources(data);
  const canControl = data?.publisher?.capabilities.input ?? false;
  const access: DesktopAccess = canControl ? picked : "view";
  const sections = useMemo(() => groupSources(canOpen && data ? data.sources : []), [canOpen, data]);

  return {
    nav,
    subtitle: data?.publisher?.deviceName ?? host?.name,
    loading: status.isLoading || !client,
    problem: problemOf(status.error),
    notices: useMemo(() => desktopNotices(data), [data]),
    sections,
    canOpen,
    showWindows: canOpen && windowsListed(data),
    footnote: policyFootnote(data),
    canControl,
    access,
    setAccess: setPicked,
    open: useCallback((source: DesktopSource) => open(source, access === "view"), [open, access]),
    thumbnailVersion,
    refreshing,
    refresh: () => void refresh(),
  };
}
