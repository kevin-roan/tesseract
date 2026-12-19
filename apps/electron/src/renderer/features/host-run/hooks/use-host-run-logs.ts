import type { TesseractClient } from "@tesseract/client";
import { useEffect, useRef } from "react";
import { useLogBuffer } from "../../../components/LogView";
import { HOST_RUN_LOG_POLL_MS, HOST_RUN_LOG_TAIL } from "../constants";
import { appendTail, type RawLogLine } from "../model";

/**
 * Polls the run's output (`after` the last sequence number seen) while it is active, plus once after it
 * ends, and shows the last HOST_RUN_LOG_TAIL lines. stderr lines are styled by the shared log view.
 */
export function useHostRunLogs(client: TesseractClient | null, runId: string | null, active: boolean) {
  const buffer = useLogBuffer(HOST_RUN_LOG_TAIL);
  const raw = useRef<RawLogLine[]>([]);
  const { appendLines, clear } = buffer;

  useEffect(() => {
    raw.current = [];
    clear();
  }, [runId, clear]);

  useEffect(() => {
    if (!client || !runId) return undefined;
    let cancelled = false;
    let after = raw.current.at(-1)?.seq;
    let loading = false;
    const load = () => {
      if (loading) return;
      loading = true;
      client
        .getHostAppRunLogs(runId, after)
        .then(({ lines, next }) => {
          if (cancelled) return;
          after = next;
          if (lines.length === 0) return;
          raw.current = appendTail(raw.current, lines, HOST_RUN_LOG_TAIL);
          appendLines(lines);
        })
        .catch(() => undefined)
        .finally(() => {
          loading = false;
        });
    };
    load();
    if (!active) return () => { cancelled = true; };
    const timer = setInterval(load, HOST_RUN_LOG_POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [client, runId, active, appendLines]);

  return { lines: buffer.lines, raw: raw.current };
}
