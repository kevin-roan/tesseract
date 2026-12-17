import { useApiQuery } from "../../../app/data";
import { OPENCODE_MODELS_KEY, OPENCODE_MODELS_STALE_MS } from "./constants";

const NO_MODELS: readonly string[] = [];

/** The `provider/model`s opencode reports on the machine; fetched only while opencode is the agent. */
export function useOpencodeModels(enabled: boolean): readonly string[] {
  const query = useApiQuery(OPENCODE_MODELS_KEY, (api, signal) => api.opencodeModels({ signal }), {
    enabled,
    staleTime: OPENCODE_MODELS_STALE_MS,
  });
  return query.data?.models ?? NO_MODELS;
}
