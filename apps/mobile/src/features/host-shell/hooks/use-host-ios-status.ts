import { useQuery } from "@tanstack/react-query";
import { isApiError } from "@tesseract/client";

import { hostKeys } from "../api/query-keys";
import { HOST_UNPAIRED } from "../utils/content";
import { iosPollInterval } from "../utils/ios";
import { useHostClient } from "./use-host-client";

export function useHostIosStatus(enabled = true) {
  const { host, client } = useHostClient();
  const key = host ? hostKeys.ios(host) : hostKeys.root;

  const status = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.hostIosStatus({ signal });
    },
    enabled: enabled && client !== null,
    refetchInterval: (query) => iosPollInterval(query.state.data),
  });

  return { status, key, client, supported: !isApiError(status.error, "not_found") };
}
