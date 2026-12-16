import { useVerdictNavigation } from "./use-verdict-navigation";
import { useVerdictLists } from "./use-verdict-queries";
import { VERDICT_STRIP_LIMIT } from "../utils/constants";

/** The active verdicts' progress above the chat list. */
export function useVerdictsStrip() {
  const nav = useVerdictNavigation();
  const { active } = useVerdictLists();
  return {
    verdicts: active.slice(0, VERDICT_STRIP_LIMIT),
    count: active.length,
    open: (verdict: { id: string }) => nav.open(verdict.id),
    list: nav.list,
  };
}
