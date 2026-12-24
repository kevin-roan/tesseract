import { useCallback, useEffect, useMemo } from "react";

import type { HeaderAction } from "@/components/ui/header";
import { useWebPageSession } from "@/features/sandbox/hooks/use-web-page-session";
import { PAGE_ACTIONS } from "@/features/sandbox/utils/actions";
import { terminalKindLabel } from "@/features/sandbox/utils/labels";
import { pageTone, stateLabel } from "@/features/sandbox/utils/states";
import { confirm } from "@/lib/confirm";
import { originOf } from "@/lib/url";

import { hostKeys } from "../api/query-keys";
import { CLOSE_CONFIRM } from "../utils/content";
import { describeHostError } from "../utils/errors";
import { useHostClient } from "./use-host-client";
import { useHostNavigation } from "./use-host-navigation";
import { useHostTerminals } from "./use-host-terminals";

export function useHostTerminalSession(terminalId: string) {
  const nav = useHostNavigation();
  const { host, hydrated, client } = useHostClient();
  const { terminals, close } = useHostTerminals();
  const terminal = terminals.data?.find((entry) => entry.id === terminalId);

  const target = useMemo(
    () => ({
      key: host ? hostKeys.page(host, terminalId) : hostKeys.root,
      client: client,
      origin: host ? originOf(host.baseUrl) : null,
    }),
    [host, client, terminalId],
  );
  const page = useWebPageSession("terminal", terminalId, (client) => client.terminalPageUrl(terminalId), client !== null, undefined, target);

  const { pairScreen } = nav;
  useEffect(() => {
    if (hydrated && !client) pairScreen();
  }, [hydrated, client, pairScreen]);

  const { mutate } = close;
  const closeShell = useCallback(async () => {
    if (await confirm(CLOSE_CONFIRM)) mutate(terminalId, { onSuccess: nav.back });
  }, [mutate, nav, terminalId]);

  const { reconnect } = page;
  const headerActions = useMemo<HeaderAction[]>(
    () => [
      { ...PAGE_ACTIONS.reconnect, onPress: reconnect },
      { ...PAGE_ACTIONS.closeSession, onPress: () => void closeShell(), disabled: close.isPending },
    ],
    [reconnect, closeShell, close.isPending],
  );

  return {
    nav,
    page,
    client,
    headerActions,
    title: terminal ? terminal.title || terminalKindLabel(terminal.kind) : "Host shell",
    subtitle: terminal?.cwd ?? host?.name,
    badge: { label: stateLabel(page.connection), tone: pageTone(page.connection) },
    closeError: close.error ? describeHostError(close.error) : null,
  };
}
