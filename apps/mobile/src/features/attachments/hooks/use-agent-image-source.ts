import { useMemo } from "react";
import { restPaths } from "@tesseract/protocol";

import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";
import { useResolvedUrl } from "@/features/tailnet";

import type { UploadSource } from "./use-upload-source";

/** Where to load an image the agent left on the host at an absolute `path`. */
export function useAgentImageSource(path: string): UploadSource | null {
  const { client } = useSandboxClient();
  const uri = useResolvedUrl(client ? client.httpUrl(restPaths.agentImage({ path })) : null);
  return useMemo(() => (uri && client ? { uri, headers: client.authHeaders() } : null), [client, uri]);
}
