import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TailnetWaitingFile } from "@tesseract/protocol";

import { confirm } from "@/lib/confirm";
import { describeError } from "@/features/sandbox/utils/errors";
import { taildropWaiting, useTailnetStatus } from "@/features/tailnet";

import { taildropKeys } from "../api/query-keys";
import { deleteSaved, deleteWaiting, receiveAndShare, savedFiles, shareUri, type SavedFile } from "../services/files";
import { WAITING_REFETCH_MS } from "../utils/constants";
import { TAILDROP_COPY } from "../utils/content";

/** Taildrop inbox: files waiting on the node, and files already moved onto the phone. */
export function useReceivedFiles() {
  const running = useTailnetStatus()?.state === "running";
  const queryClient = useQueryClient();
  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: taildropKeys.all }), [queryClient]);

  const waiting = useQuery({
    queryKey: taildropKeys.waiting(),
    queryFn: taildropWaiting,
    enabled: running,
    refetchInterval: running ? WAITING_REFETCH_MS : false,
  });
  const saved = useQuery({ queryKey: taildropKeys.saved(), queryFn: async () => savedFiles() });

  const open = useMutation({ mutationFn: (file: TailnetWaitingFile) => receiveAndShare(file.name), onSettled: invalidate });
  const share = useMutation({ mutationFn: (file: SavedFile) => shareUri(file.uri, file.name) });
  const removeWaiting = useMutation({ mutationFn: (file: TailnetWaitingFile) => deleteWaiting(file.name), onSettled: invalidate });
  const removeSaved = useMutation({ mutationFn: async (file: SavedFile) => deleteSaved(file), onSettled: invalidate });

  const { mutate: removeWaitingNow } = removeWaiting;
  const { mutate: removeSavedNow } = removeSaved;

  const confirmRemoveWaiting = useCallback(
    async (file: TailnetWaitingFile) => {
      if (await confirm(TAILDROP_COPY.deleteTitle(file.name))) removeWaitingNow(file);
    },
    [removeWaitingNow],
  );
  const confirmRemoveSaved = useCallback(
    async (file: SavedFile) => {
      if (await confirm(TAILDROP_COPY.deleteTitle(file.name))) removeSavedNow(file);
    },
    [removeSavedNow],
  );

  const failure = waiting.error ?? open.error ?? share.error ?? removeWaiting.error ?? removeSaved.error;
  const { refetch: refetchWaiting } = waiting;
  const { refetch: refetchSaved } = saved;

  return {
    running,
    waiting: waiting.data ?? [],
    saved: saved.data ?? [],
    loading: running && waiting.isPending,
    opening: open.isPending ? open.variables.name : null,
    open: open.mutate,
    share: share.mutate,
    removeWaiting: confirmRemoveWaiting,
    removeSaved: confirmRemoveSaved,
    error: failure ? describeError(failure) : null,
    refreshing: waiting.isRefetching,
    refresh: useCallback(() => {
      void refetchWaiting();
      void refetchSaved();
    }, [refetchWaiting, refetchSaved]),
  };
}
