import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isApiError } from "@tesseract/client";
import { useEffect } from "react";
import { describeError, useConnectionClient } from "../../../app/connection";
import { speechApi } from "../../../features/speech/engine";
import { usePreferencesToast } from "../shared/use-preferences-toast";
import { PIPER_POLL_MS, piperQueryKey } from "./constants";
import { READ_ALOUD_LABELS as L } from "./labels";

/** The Piper voices of the connected computer and their downloads. */
export function usePiperVoices() {
  const client = useConnectionClient();
  const queryClient = useQueryClient();
  const toast = usePreferencesToast();
  const key = piperQueryKey(client?.baseUrl ?? null);
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => client!.tts({ signal }),
    enabled: client !== null,
    retry: false,
    staleTime: 0,
    refetchInterval: ({ state }) => (state.data?.voices.some((voice) => voice.installing) ? PIPER_POLL_MS : false),
  });
  const install = useMutation({
    mutationFn: (id: string) => client!.installTtsVoice(id),
    onSuccess: (status) => queryClient.setQueryData(key, status),
    onError: (error) => toast(L.downloadFailed(describeError(error)), true),
  });
  const remove = useMutation({
    mutationFn: (id: string) => client!.deleteTtsVoice(id),
    onSuccess: (status) => queryClient.setQueryData(key, status),
    onError: (error) => toast(L.deleteFailed(describeError(error)), true),
  });
  const installed = query.data?.voices.filter((voice) => voice.installed).map((voice) => voice.id).join();
  useEffect(() => speechApi.engine.refresh?.(), [installed]);

  const message = !client
    ? L.piperOffline
    : isApiError(query.error) && query.error.status === 404
      ? L.piperOutdated
      : query.error
        ? describeError(query.error)
        : !query.data
          ? L.piperLoading
          : !query.data.supported
            ? L.piperUnsupported
            : undefined;
  return {
    status: message ? null : query.data!,
    message,
    download: (id: string) => install.mutate(id),
    remove: (id: string, onRemoved: () => void) => remove.mutate(id, { onSuccess: onRemoved }),
    removing: remove.isPending,
  };
}
