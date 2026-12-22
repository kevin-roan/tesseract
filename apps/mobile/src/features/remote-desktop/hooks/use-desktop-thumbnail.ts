import { useMemo } from "react";
import { restPaths } from "@tesseract/protocol";

import { useHostClient } from "@/features/host-shell/hooks/use-host-client";
import { useResolvedUrl } from "@/features/tailnet";

/** Where to load a source's JPEG preview; `version` changes the URL so a refresh shows the new picture. */
export function useDesktopThumbnail(sourceId: string, available: boolean, version: number) {
  const { client } = useHostClient();
  const path = client && available ? `${client.httpUrl(restPaths.desktopSourceThumbnail(sourceId))}?v=${version}` : null;
  const uri = useResolvedUrl(path);
  return useMemo(() => (uri && client ? { uri, headers: client.authHeaders() } : null), [uri, client]);
}
