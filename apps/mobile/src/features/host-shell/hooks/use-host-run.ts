import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HostAppRun, HostAppRunActionRequest } from "@tesseract/protocol";

import { hostKeys } from "../api/query-keys";
import { HOST_UNPAIRED } from "../utils/content";
import { describeHostError } from "../utils/errors";
import {
  appendRunLogs,
  buildRunRequest,
  EMPTY_RUN_LOGS,
  isRunLive,
  newDefineRow,
  RUN_POLL_MS,
  runStateLabel,
  runStateTone,
  type DefineRow,
  type RunLogs,
} from "../utils/run";
import { useHostClient } from "./use-host-client";
import { useHostNavigation } from "./use-host-navigation";

export function useHostRun() {
  const nav = useHostNavigation();
  const queryClient = useQueryClient();
  const { host, hydrated, client } = useHostClient();
  const [folder, setFolder] = useState("");
  const [args, setArgs] = useState("");
  const nextRow = useRef(1);
  const [defines, setDefines] = useState<DefineRow[]>(() => [newDefineRow(0)]);
  const [runId, setRunId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const runKey = host && runId ? hostKeys.run(host, runId) : hostKeys.root;
  const logsKey = host && runId ? hostKeys.runLogs(host, runId) : hostKeys.root;

  const run = useQuery({
    queryKey: runKey,
    queryFn: ({ signal }) => {
      if (!client || !runId) throw new Error(HOST_UNPAIRED);
      return client.getHostAppRun(runId, { signal });
    },
    enabled: client !== null && runId !== null,
    refetchInterval: (query) => (isRunLive(query.state.data) || query.state.data === undefined ? RUN_POLL_MS : false),
  });
  const current = run.data ?? null;
  const live = isRunLive(current);

  const logs = useQuery({
    queryKey: logsKey,
    queryFn: async ({ signal }) => {
      if (!client || !runId) throw new Error(HOST_UNPAIRED);
      const before = queryClient.getQueryData<RunLogs>(logsKey) ?? EMPTY_RUN_LOGS;
      const result = await client.getHostAppRunLogs(runId, before.next, { signal });
      return appendRunLogs(before, result);
    },
    enabled: client !== null && runId !== null,
    refetchInterval: live ? RUN_POLL_MS : false,
  });

  const adopt = useCallback(
    (next: HostAppRun) => {
      if (!host) return;
      queryClient.setQueryData<HostAppRun>(hostKeys.run(host, next.id), next);
      setRunId(next.id);
    },
    [queryClient, host],
  );

  const start = useMutation({
    mutationFn: (request: Parameters<NonNullable<typeof client>["startHostAppRun"]>[0]) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.startHostAppRun(request);
    },
    onSuccess: adopt,
  });

  const stop = useMutation({
    mutationFn: (id: string) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.stopHostAppRun(id);
    },
    onSuccess: adopt,
  });

  const action = useMutation({
    mutationFn: (kind: HostAppRunActionRequest["action"]) => {
      if (!client || !runId) throw new Error(HOST_UNPAIRED);
      return client.hostAppRunAction(runId, kind);
    },
    onSuccess: adopt,
  });

  const failure = start.error ?? stop.error ?? action.error ?? run.error;

  const { pairScreen } = nav;
  useEffect(() => {
    if (hydrated && !client) pairScreen();
  }, [hydrated, client, pairScreen]);

  const submit = () => {
    const built = buildRunRequest({ folder, defines, args });
    if (!built.ok) return setFormError(built.error);
    setFormError(null);
    start.reset();
    start.mutate(built.request);
  };

  const updateDefine = (id: number, field: "key" | "value", text: string) =>
    setDefines((rows) => rows.map((row) => (row.id === id ? { ...row, [field]: text } : row)));
  const addDefine = () => setDefines((rows) => [...rows, newDefineRow((nextRow.current += 1))]);
  const removeDefine = (id: number) =>
    setDefines((rows) => {
      const left = rows.filter((row) => row.id !== id);
      return left.length > 0 ? left : [newDefineRow((nextRow.current += 1))];
    });

  const actions = useMemo(() => current?.actions ?? [], [current]);

  return {
    nav,
    subtitle: host?.name,
    form: { folder, setFolder, args, setArgs, defines, updateDefine, addDefine, removeDefine, disabled: live || start.isPending },
    run: current,
    state: { label: runStateLabel(current), tone: runStateTone(current), live },
    logs: (logs.data ?? EMPTY_RUN_LOGS).lines,
    notice: formError ?? (failure ? describeHostError(failure) : null) ?? current?.error ?? null,
    start: { submit, pending: start.isPending },
    stop: { press: () => current && stop.mutate(current.id), pending: stop.isPending },
    reload: { visible: live && actions.includes("reload"), press: () => action.mutate("reload"), pending: action.isPending },
    restart: { visible: live && actions.includes("restart"), press: () => action.mutate("restart"), pending: action.isPending },
  };
}

export type HostRunState = ReturnType<typeof useHostRun>;
