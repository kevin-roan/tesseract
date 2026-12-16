import { useServerEvent } from "../../../app/connection";
import { useVerdictsCache } from "./use-verdicts-cache";

/** Keeps the verdict list live from the events socket. */
export function useVerdictEvents(): void {
  const cache = useVerdictsCache();
  useServerEvent("verdict.updated", (event) => cache.upsert(event.verdict));
  useServerEvent("verdict.deleted", (event) => cache.remove(event.id));
  useServerEvent("hello", () => cache.refresh());
}
