import { useQuery } from "@tanstack/react-query";

import { hostKeys } from "../api/query-keys";
import { androidPollInterval } from "../utils/android";
import { HOST_UNPAIRED } from "../utils/content";
import { useHostClient } from "./use-host-client";

export function useHostAndroidStatus(enabled = true) {
  const { host, client } = useHostClient();
  const key = host ? hostKeys.android(host) : hostKeys.root;

  const status = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => {
      if (!client) throw new Error(HOST_UNPAIRED);
      return client.hostAndroidStatus({ signal });
    },
    enabled: enabled && client !== null,
    refetchInterval: (query) => androidPollInterval(query.state.data),
  });

  return { status, key, host, client };
}
