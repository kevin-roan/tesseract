import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";

import { createLogger } from "@/lib/logger";
import { areWidgetsSupported, setWidgetSnapshot, type WidgetSnapshot } from "@/modules/tesseract-island";

import { WIDGET_WRITE_THROTTLE_MS } from "../utils/constants";
import { widgetSignature } from "../utils/snapshot";

const log = createLogger("widgets");

/** Hands changed snapshots to the widgets, at most once per interval, and the latest one when the app leaves the screen. */
export function useWidgetSync(snapshot: WidgetSnapshot | null): void {
  const latest = useRef(snapshot);
  const written = useRef<string | null>(null);
  const writtenAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const write = useCallback((force = false) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const next = latest.current;
    if (!next || !areWidgetsSupported()) return;
    const signature = widgetSignature(next);
    if (!force && signature === written.current) return;
    written.current = signature;
    writtenAt.current = Date.now();
    setWidgetSnapshot(next).catch((error: unknown) => {
      written.current = null;
      log.warn("update failed", error);
    });
  }, []);

  useEffect(() => {
    latest.current = snapshot;
    if (!snapshot || timer.current) return;
    timer.current = setTimeout(write, Math.max(0, writtenAt.current + WIDGET_WRITE_THROTTLE_MS - Date.now()));
  }, [snapshot, write]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "background") write(true);
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [write]);
}
