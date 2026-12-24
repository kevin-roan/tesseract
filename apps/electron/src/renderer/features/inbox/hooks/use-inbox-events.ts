import { useServerEvent } from "../../../app/connection";
import { useInboxListCache } from "./use-inbox-list-cache";

/** Keeps the inbox live from the events socket, also after items were read on another device. */
export function useInboxEvents(): void {
  const { refresh } = useInboxListCache();
  useServerEvent("inbox.updated", refresh);
  useServerEvent("hello", refresh);
}
