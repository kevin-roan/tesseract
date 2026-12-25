import type { AgentRun } from "@tesseract/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { useApiClient, useApiQuery } from "../../../app/data";
import { showToast } from "../../../components/Toast";
import { ACCOUNT_CARRY_LABELS as L } from "../../../features/agents/labels";
import { ACCOUNT_PICKER_KEYS } from "../shared/constants";

export type CarriedChat = Pick<AgentRun, "agent" | "sessionId" | "projectId" | "claudeAccountId">;

export interface AccountCarry {
  /** Set while asking: the account the chat lives on and the one new runs use. */
  dialog: { from: string; to: string } | null;
  busy: boolean;
  /** True while a switch waits for the answer: queued replies hold until then. */
  holding: boolean;
  /** Runs `send` now, or after the user chose when the chat lives on another account than the selected one. */
  guard(send: () => void): void;
  /** Copies the chat into the selected account's Claude folder (on the controller's machine), then sends. */
  copy(): void;
  /** Leaves the chat on its account (it continues there), then sends. */
  keep(): void;
  /** Closes without choosing; a held message is not sent. */
  dismiss(): void;
}

/**
 * Switching the Claude account while a chat is open asks whether to bring the chat over. Copying is a local
 * file copy between the accounts' `.claude*` folders (`POST /v1/sessions/:id/copy`); without it the chat keeps
 * running on the account that holds it. Sending in a chat that lives elsewhere asks the same, once per chat and account.
 */
export function useAccountCarry(run: CarriedChat | null, running: boolean): AccountCarry {
  const client = useApiClient();
  const projectId = run?.projectId ?? null;
  const accounts = useApiQuery(ACCOUNT_PICKER_KEYS.accounts, (api, signal) => api.claudeAccounts({ signal }));
  const project = useApiQuery([...ACCOUNT_PICKER_KEYS.project, projectId], (api, signal) => api.getProject(projectId!, { signal }), {
    enabled: projectId !== null,
  });
  const list = accounts.data;
  const target = list && (projectId === null || project.data) ? ((projectId ? project.data?.claudeAccountId : null) ?? list.defaultAccountId) : null;
  const sessionId = run?.agent === "claude" ? run.sessionId : null;
  const from = run?.claudeAccountId ?? null;
  const folderOf = (id: string | null) => list?.accounts.find((account) => account.id === id)?.configDir;
  const fromFolder = folderOf(from);
  const targetFolder = folderOf(target);
  const mismatch = sessionId !== null && from !== null && target !== null && fromFolder !== undefined && targetFolder !== undefined && fromFolder !== targetFolder;
  const key = mismatch ? `${sessionId}>${target}` : null;

  const [decided, setDecided] = useState<ReadonlySet<string>>(() => new Set());
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const undecided = key !== null && !decided.has(key);

  const settled = from !== null && from === target;
  useEffect(() => {
    if (settled) setDecided(new Set());
  }, [settled]);

  /** A switch made while Claude was still working is asked about once the run ends. */
  const seen = useRef<{ sessionId: string | null; target: string | null }>({ sessionId: null, target: null });
  const [askWhenIdle, setAskWhenIdle] = useState(false);
  useEffect(() => {
    const previous = seen.current;
    seen.current = { sessionId, target };
    if (previous.sessionId === sessionId && previous.target !== null && target !== null && previous.target !== target) setAskWhenIdle(true);
    if (previous.sessionId !== sessionId) {
      setAskWhenIdle(false);
      setOpen(false);
      pending.current = null;
    }
  }, [sessionId, target]);
  useEffect(() => {
    if (!askWhenIdle || running) return;
    setAskWhenIdle(false);
    if (undecided) setOpen(true);
  }, [askWhenIdle, running, undecided]);

  const decide = useCallback(() => {
    if (key) setDecided((current) => new Set(current).add(key));
  }, [key]);

  const finish = useCallback((send: boolean) => {
    const held = pending.current;
    pending.current = null;
    setOpen(false);
    if (send) held?.();
  }, []);

  const guard = useCallback(
    (send: () => void) => {
      if (!undecided) {
        send();
        return;
      }
      pending.current = send;
      setOpen(true);
    },
    [undecided],
  );

  const copy = useCallback(() => {
    if (!client || !sessionId || !target || busy) return;
    setBusy(true);
    client.copyClaudeSession(sessionId, { accountId: target }).then(
      () => {
        setBusy(false);
        decide();
        showToast(L.copied(target));
        finish(true);
      },
      (error: unknown) => {
        setBusy(false);
        showToast(L.failed(describeError(error)), { tone: "danger" });
        finish(false);
      },
    );
  }, [busy, client, decide, finish, sessionId, target]);

  const keep = useCallback(() => {
    decide();
    if (from) showToast(L.kept(from));
    finish(true);
  }, [decide, finish, from]);

  const dismiss = useCallback(() => {
    if (!busy) finish(false);
  }, [busy, finish]);

  const dialog = open && undecided && from && target ? { from, to: target } : null;
  return {
    dialog,
    busy,
    holding: dialog !== null || (askWhenIdle && undecided),
    guard,
    copy,
    keep,
    dismiss,
  };
}
