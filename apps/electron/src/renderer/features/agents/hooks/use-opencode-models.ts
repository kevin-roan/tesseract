import type { OpencodeModelList } from "@tesseract/protocol";
import { useApiQuery } from "../../../app/data";
import { OPENCODE_MODELS_KEY, OPENCODE_MODELS_STALE_MS } from "../constants";

/** The models opencode reports on the machine, for controllers without providers. */
export function useOpencodeModels(enabled: boolean): OpencodeModelList | undefined {
  return useApiQuery(OPENCODE_MODELS_KEY, (api, signal) => api.opencodeModels({ signal }), {
    enabled,
    staleTime: OPENCODE_MODELS_STALE_MS,
  }).data;
}
