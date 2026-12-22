import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TerminalInfo } from "@tesseract/protocol";

import { TERMINAL_DEFAULT_SIZE } from "@/features/sandbox/utils/constants";

import { hostKeys } from "../api/query-keys";
import { HOST_UNPAIRED } from "../utils/content";
import { useHostClient } from "./use-host-client";

export function useHostTerminals() {
  const { host, client } = useHostClient();
  const queryClient = useQueryClient();
  const key = host ? hostKeys.terminals(host) : hostKeys.root;

  const terminals = useQuery({
    queryKey: key,
    queryFn: () => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.listTerminals();
    },
    enabled: client !== null,
  });

  const replace = useCallback(
    (terminal: TerminalInfo) =>
      queryClient.setQueryData<TerminalInfo[]>(key, (list) => [terminal, ...(list ?? []).filter((entry) => entry.id !== terminal.id)]),
    [queryClient, key],
  );

  const create = useMutation({
    mutationFn: () => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.createTerminal({ kind: "shell", ...TERMINAL_DEFAULT_SIZE });
    },
    onSuccess: replace,
  });

  const close = useMutation({
    mutationFn: (id: string) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.closeTerminal(id);
    },
    onSuccess: replace,
  });

  return { terminals, create, close };
}
