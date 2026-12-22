import { useEffect } from "react";
import { AppState } from "react-native";

import { createLogger } from "@/lib/logger";

import { resumeTailnet } from "../services/tailnet";

const log = createLogger("lifecycle");

const resume = () => {
  resumeTailnet().catch((error: unknown) => log.warn("resume failed", error));
};

export function useTailnetLifecycle(): void {
  useEffect(() => {
    resume();
    let backgroundedAt: number | null = null;
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") backgroundedAt = Date.now();
      if (next === "active" && backgroundedAt !== null) {
        log.info("foreground", { awayMs: Date.now() - backgroundedAt });
        backgroundedAt = null;
        resume();
      } else log.info(`app state ${next}`);
    });
    return () => subscription.remove();
  }, []);
}
