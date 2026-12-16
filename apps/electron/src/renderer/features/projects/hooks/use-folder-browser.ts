import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { folderCrumbs } from "../model";
import { describeError, useConnectionClient, useConnectionState } from "../../../app/connection";

/** Folders of the active direct access machine, one level at a time. */
export function useFolderBrowser(enabled: boolean) {
  const client = useConnectionClient();
  const machine = useConnectionState((state) => state.config?.apiUrl ?? null);
  const [path, setPath] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["host-folders", machine, path],
    queryFn: ({ signal }) => {
      if (!client) throw new Error("offline");
      return client.hostFolders(path ?? undefined, { signal });
    },
    enabled: enabled && client !== null,
    retry: false,
    staleTime: 0,
  });
  return {
    crumbs: query.data ? folderCrumbs(query.data.path, query.data.root ?? query.data.home) : [],
    path: query.data?.path ?? path,
    parent: query.data?.parent ?? null,
    entries: query.data?.entries ?? [],
    loading: query.isFetching && !query.data,
    error: query.error ? describeError(query.error) : null,
    open: setPath,
    reset: () => setPath(null),
  };
}
