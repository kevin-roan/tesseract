import { useEffect, useMemo, useState } from "react";
import type { AgentShell } from "@tesseract/protocol";

import { sandboxKeys } from "../api/query-keys";
import { SHELLS_REFRESH_INTERVAL_MS } from "../utils/constants";
import { useSandboxQuery } from "./use-sandbox-query";

const NO_SHELLS: readonly AgentShell[] = [];
const MAX_LOG_LINES = 60;

/**
 * Background shells Claude left running, e.g. a dev server, with the open one's log tail. A finished run can
 * still have some: the controller ends a run once Claude answers, and lists shells an earlier turn of the chat left up.
 */
export function useAgentShells(runId: string, running: boolean) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [anyRunning, setAnyRunning] = useState(false);

  const list = useSandboxQuery(
    (sandboxId) => sandboxKeys.agentShells(sandboxId, runId),
    (client, signal) => client.listAgentShells(runId, { signal }),
    { refetchInterval: running || anyRunning ? SHELLS_REFRESH_INTERVAL_MS : undefined },
  );
  useEffect(() => setAnyRunning((list.data ?? NO_SHELLS).some((shell) => shell.running)), [list.data]);
  const shells = useMemo(() => (list.data ?? NO_SHELLS).filter((shell) => shell.running || shell.id === openId), [list.data, openId]);
  const open = shells.find((shell) => shell.id === openId) ?? null;

  const log = useSandboxQuery(
    (sandboxId) => sandboxKeys.agentShellLog(sandboxId, runId, open?.id ?? ""),
    (client, signal) => client.agentShellLog(runId, open?.id ?? "", { signal }),
    { enabled: open !== null, refetchInterval: open?.running ? SHELLS_REFRESH_INTERVAL_MS : undefined },
  );
  const logText = useMemo(() => {
    const lines = (log.data?.text ?? "").replace(/\r?\n$/, "").split(/\r?\n/);
    return lines.slice(-MAX_LOG_LINES).join("\n");
  }, [log.data?.text]);

  return {
    shells,
    runningCount: shells.filter((shell) => shell.running).length,
    openId: open?.id ?? null,
    logText,
    logLoading: open !== null && log.isLoading,
    toggle: (id: string) => setOpenId((current) => (current === id ? null : id)),
  };
}
