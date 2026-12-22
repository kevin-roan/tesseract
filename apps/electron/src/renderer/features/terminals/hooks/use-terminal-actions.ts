import type { TerminalInfo } from "@tesseract/protocol";
import { useCallback, useMemo, useRef } from "react";
import { showToast } from "../../../components/Toast";
import { ERROR_LABELS } from "../labels";
import { estimateGrid, nextSelection } from "../model";
import { useTerminalsScope } from "../scope";
import type { LaunchRequest } from "../types";
import { useTerminalsCache } from "./use-terminals-list";

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export interface StageMeasure {
  width: number;
  height: number;
}

export interface TerminalActions {
  select(id: string): void;
  launch(request: LaunchRequest): Promise<string | null>;
  requestClose(id: string): void;
  /** `next` is selected instead of the neighbour in the list. */
  remove(id: string, next?: string | null): Promise<void>;
  hasEnded(id: string): boolean;
  restart(id: string): void;
  reconnect(id: string): void;
}

export function useTerminalActions(sessions: readonly TerminalInfo[] | null, measureStage: () => StageMeasure | null): TerminalActions {
  const { sessions: terminalSessions, ui: useTerminalsUi, useClient } = useTerminalsScope();
  const client = useClient();
  const cache = useTerminalsCache();
  const busy = useRef(false);
  const latest = useRef({ sessions, measureStage });
  latest.current = { sessions, measureStage };

  const select = useCallback((id: string) => {
    const ui = useTerminalsUi.getState();
    ui.unhide(id);
    ui.setSelected(id);
    ui.setDrawerOpen(false);
    terminalSessions.attach(id);
  }, [terminalSessions, useTerminalsUi]);

  const launch = useCallback(
    async ({ kind, projectId }: LaunchRequest): Promise<string | null> => {
      if (busy.current) return null;
      const ui = useTerminalsUi.getState();
      if (!client) {
        showToast(ERROR_LABELS.create(ERROR_LABELS.notConnected));
        return null;
      }
      busy.current = true;
      ui.setCreating(true);
      try {
        const current = terminalSessions.get(ui.selectedId)?.host.grid();
        const stage = latest.current.measureStage();
        const grid = current && current.cols > 0 ? current : estimateGrid(stage?.width ?? 0, stage?.height ?? 0);
        const info = await client.createTerminal({ kind, cols: grid.cols, rows: grid.rows, ...(projectId ? { projectId } : {}) });
        cache.upsertTerminal(info);
        select(info.id);
        return info.id;
      } catch (error) {
        showToast(ERROR_LABELS.create(message(error)));
        return null;
      } finally {
        busy.current = false;
        useTerminalsUi.getState().setCreating(false);
      }
    },
    [client, cache, select, terminalSessions, useTerminalsUi],
  );

  const remove = useCallback(
    async (id: string, preferred: string | null = null) => {
      if (!client) return;
      try {
        await client.closeTerminal(id);
      } catch (error) {
        showToast(ERROR_LABELS.close(message(error)));
        return;
      }
      const ui = useTerminalsUi.getState();
      const order = (latest.current.sessions ?? []).map((session) => session.id);
      const wasCurrent = ui.selectedId === id;
      const next = wasCurrent ? preferred ?? nextSelection(order, ui.attached, id) : ui.selectedId;
      ui.hide(id);
      terminalSessions.detach(id);
      cache.removeTerminal(id);
      if (wasCurrent) {
        ui.setSelected(next);
        if (next) terminalSessions.attach(next);
      }
    },
    [client, cache, terminalSessions, useTerminalsUi],
  );

  const hasEnded = useCallback(
    (id: string) => {
      const state = useTerminalsUi.getState().live[id]?.state ?? latest.current.sessions?.find((session) => session.id === id)?.state;
      return state === "exited";
    },
    [useTerminalsUi],
  );

  const requestClose = useCallback(
    (id: string) => {
      if (hasEnded(id)) void remove(id);
      else useTerminalsUi.getState().setConfirmId(id);
    },
    [hasEnded, remove, useTerminalsUi],
  );

  const restart = useCallback(
    (id: string) => {
      const info = latest.current.sessions?.find((session) => session.id === id);
      if (info) void launch({ kind: info.kind, projectId: info.projectId });
    },
    [launch],
  );

  const reconnect = useCallback((id: string) => terminalSessions.get(id)?.link.reconnect(), [terminalSessions]);

  return useMemo(() => ({ select, launch, requestClose, remove, hasEnded, restart, reconnect }), [select, launch, requestClose, remove, hasEnded, restart, reconnect]);
}
