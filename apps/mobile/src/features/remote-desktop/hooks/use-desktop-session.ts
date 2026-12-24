import { useCallback, useMemo, useRef, useState } from "react";
import type { TesseractClient } from "@tesseract/client";
import type { DesktopPageCommand, DesktopPageState } from "@tesseract/protocol";

import { describeHostError } from "@/features/host-shell/utils/errors";
import { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import { desktopCommandMessage, desktopCommandScript } from "@/features/sandbox/utils/web-bridge";
import { originOf } from "@/lib/url";

import { desktopKeys } from "../api/query-keys";
import type { DesktopAccess, DesktopSurface } from "../types";
import { controlToggle, desktopBadge, isFinalViewState, parseDesktopState } from "../utils/view";
import { useDesktopStatus } from "./use-desktop-status";

export type DesktopSessionOptions = {
  source: string;
  viewOnly: boolean;
  /** Pins the paired computer; the active one by default. */
  sandboxId?: string;
  surface: DesktopSurface;
};

/** One `/ui/desktop` page: its URL, the state it reports and the commands it takes. Mount it anew for another source. */
export function useDesktopSession({ source, viewOnly, sandboxId, surface }: DesktopSessionOptions) {
  const { status, host, hydrated, client } = useDesktopStatus(true, undefined, sandboxId);

  const target = useMemo(
    () => ({
      key: host ? desktopKeys.page(host, source, viewOnly, surface) : desktopKeys.root,
      client: client,
      origin: host ? originOf(host.baseUrl) : null,
    }),
    [host, client, source, viewOnly, surface],
  );
  /** Whether a reload may ask for control: not after it was refused, revoked or given back. */
  const wantsControl = useRef(!viewOnly);
  const build = useCallback(
    (client: TesseractClient) => client.desktopPageUrl(wantsControl.current ? { source } : { source, view: "1" }),
    [source],
  );
  const page = useWebPageSession("desktop", source, build, client !== null && source !== "", undefined, target);
  const { surfaceRef, handleMessage: handlePageMessage, reconnect, url } = page;

  const [reported, setReported] = useState<{ url: string | null; state: DesktopPageState } | null>(null);
  const state = reported && reported.url === url ? reported.state : null;
  const streaming = state?.state === "streaming";

  const handleMessage = useCallback(
    (raw: string) => {
      const next = parseDesktopState(raw);
      if (next) {
        setReported({ url, state: next });
        if (next.state === "streaming") wantsControl.current = next.control || next.controlPending;
      }
      handlePageMessage(raw);
    },
    [handlePageMessage, url],
  );

  const send = useCallback(
    (command: DesktopPageCommand) => {
      const surface = surfaceRef.current;
      if (!surface?.run(desktopCommandScript(command))) surface?.post(desktopCommandMessage(command));
    },
    [surfaceRef],
  );

  const control = controlToggle(state);
  const access = control.value;
  const setAccess = useCallback(
    (next: DesktopAccess) => {
      if (next !== access) send({ kind: next === "control" ? "request-control" : "release-control" });
    },
    [access, send],
  );

  /** Whether this session has, awaits or will ask for control; another surface that takes over starts the same way. */
  const keepsControl = useCallback(() => wantsControl.current, []);

  return {
    page: { ...page, handleMessage },
    state,
    streaming,
    ended: isFinalViewState(state?.state),
    controlling: streaming && state?.control === true,
    control,
    setAccess,
    keepsControl,
    badge: desktopBadge(state, page.connection),
    note: page.error ? describeHostError(page.error) : control.note ?? state?.message ?? null,
    send,
    reconnect,
    status,
    host,
    hydrated,
    client,
    publisher: status.data?.publisher ?? null,
  };
}

export type DesktopSession = ReturnType<typeof useDesktopSession>;
