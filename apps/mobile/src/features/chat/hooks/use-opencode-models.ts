import type { OpencodeModelList } from "@tesseract/protocol";

import { useSandboxQuery } from "@/features/sandbox/hooks/use-sandbox-query";

import { fetchOpencodeModels } from "../api/opencode-models";
import { chatKeys } from "../api/query-keys";

const OPENCODE_MODELS_STALE_MS = 60_000;
const NO_MODELS: string[] = [];
const NO_EFFORTS: OpencodeModelList["efforts"] = {};

export function useOpencodeModels(enabled: boolean) {
  const query = useSandboxQuery((sandboxId) => chatKeys.opencodeModels(sandboxId), fetchOpencodeModels, {
    enabled,
    staleTime: OPENCODE_MODELS_STALE_MS,
  });
  return {
    models: query.data?.models ?? NO_MODELS,
    efforts: query.data?.efforts ?? NO_EFFORTS,
    available: query.data?.available ?? true,
    loading: query.isLoading,
    error: query.error,
  };
}
