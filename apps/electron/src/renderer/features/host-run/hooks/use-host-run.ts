import type { TesseractClient } from "@tesseract/client";
import type { AppRunAction, HostAppRun } from "@tesseract/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "../../../app/connection";
import { HOST_RUN_POLL_MS, HOST_RUN_TARGET } from "../constants";
import { HOST_RUN_LABELS } from "../labels";
import { isRunActive, type HostRunButtonAction } from "../model";
import type { HostRunRequest } from "../types";

export interface HostRunHandle {
  run: HostAppRun | null;
  busy: boolean;
  error: string | null;
  start(request: HostRunRequest): void;
  stop(): void;
  act(action: Extract<AppRunAction, "reload" | "restart">): void;
}

export function useHostRun(client: TesseractClient | null): HostRunHandle {
  const [run, setRun] = useState<HostAppRun | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const runId = useRef<string | null>(null);

  const active = isRunActive(run);
  const id = run?.id ?? null;
  runId.current = id;

  useEffect(() => {
    if (!client || !active || !id) return undefined;
    let cancelled = false;
    const timer = setInterval(() => {
      client
        .getHostAppRun(id)
        .then((next) => {
          if (!cancelled && runId.current === id) setRun(next);
        })
        .catch(() => undefined);
    }, HOST_RUN_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, active, id]);

  const start = useCallback(
    (request: HostRunRequest) => {
      if (!client) return;
      setBusy(true);
      setError(null);
      client
        .startHostAppRun({ target: HOST_RUN_TARGET, cwd: request.folder, dartDefines: request.dartDefines, args: request.args })
        .then(setRun)
        .catch((failure: unknown) => setError(HOST_RUN_LABELS.startFailed(describeError(failure))))
        .finally(() => setBusy(false));
    },
    [client],
  );

  const stop = useCallback(() => {
    if (!client || !runId.current) return;
    setBusy(true);
    setError(null);
    client
      .stopHostAppRun(runId.current)
      .then(setRun)
      .catch((failure: unknown) => setError(HOST_RUN_LABELS.stopFailed(describeError(failure))))
      .finally(() => setBusy(false));
  }, [client]);

  const act = useCallback(
    (action: Extract<AppRunAction, "reload" | "restart">) => {
      if (!client || !runId.current) return;
      setBusy(true);
      setError(null);
      client
        .hostAppRunAction(runId.current, action)
        .then(setRun)
        .catch((failure: unknown) => setError(HOST_RUN_LABELS.actionFailed(action, describeError(failure))))
        .finally(() => setBusy(false));
    },
    [client],
  );

  return { run, busy, error, start, stop, act };
}
