import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { onlineManager, useQueryClient } from "@tanstack/react-query";

import { recoverTailnet, survivedBackground } from "@/features/tailnet";
import { createLogger } from "@/lib/logger";

import { applyServerEvent, resyncSandbox } from "../api/cache";
import { useConnectionStore } from "../store/connection-store";
import type { SandboxIssue, SandboxLink } from "../types";
import {
  EVENTS_DROPS_BEFORE_RECOVERY,
  EVENTS_DROPS_BEFORE_RESTART,
  EVENTS_MAX_RECONNECT_DELAY_MS,
  EVENTS_RESUME_CHECK_MS,
  EVENTS_SUSPENDED_AFTER_MS,
} from "../utils/constants";
import { issueForError } from "../utils/errors";
import { useSandboxClient } from "./use-sandbox-client";

const log = createLogger("events");

export function useSandboxLink(): SandboxLink {
  const { sandbox, client } = useSandboxClient();
  return useConnectionStore((state) => (sandbox && client ? (state.links[sandbox.id] ?? "connecting") : "idle"));
}

export function useSandboxIssue(): SandboxIssue | null {
  const { sandbox } = useSandboxClient();
  return useConnectionStore((state) => (sandbox ? (state.issues[sandbox.id] ?? null) : null));
}

/**
 * One events socket for the active sandbox. The client already reconnects with
 * backoff after abnormal closes; this also skips the wait when the app returns
 * to the foreground or the network comes back, and opens a fresh socket if the
 * previous one gave up for good (for example after a rejected ticket).
 * Attempts that keep failing rebuild the tailnet forwards and then restart the
 * node, which is what relaunching the app used to do. A socket that looks open
 * after the app was in the background is replaced, since it may have died while
 * the app was suspended; after more than a few seconds away the tailnet node is
 * refreshed first, as its own sockets die the same way. If no hello follows
 * within seconds the node is restarted right away, instead of waiting out the
 * idle timeout of each attempt.
 * A rejected token or a protocol version mismatch is recorded as the sandbox's
 * issue so the hub can ask for a new pairing; a successful handshake clears it.
 */
export function useSandboxEvents(): SandboxLink {
  const { sandbox, client } = useSandboxClient();
  const queryClient = useQueryClient();
  const setLink = useConnectionStore((state) => state.setLink);
  const setIssue = useConnectionStore((state) => state.setIssue);
  const retryNonce = useConnectionStore((state) => state.retryNonce);
  const sandboxId = sandbox?.id ?? null;
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    if (!sandboxId || !client) return;
    let disposed = false;
    let drops = 0;
    let live = false;
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    log.info("open", { sandboxId, generation, retryNonce });
    const recover = (restart: boolean, replace = false) =>
      recoverTailnet({ restart })
        .catch((error: unknown) => log.warn("recover failed", error))
        .then(() => {
          if (disposed) return;
          if (replace && connection.state === "open") connection.reconnect();
          else revive();
        });
    const connection = client.openEvents(
      {
        onEvent: (event) => {
          if (event.type === "hello") {
            log.info("hello");
            live = true;
            drops = 0;
            setIssue(sandboxId, null);
            void resyncSandbox(queryClient, sandboxId);
          } else applyServerEvent(queryClient, sandboxId, event);
        },
        onError: (error) => {
          const issue = issueForError(error);
          log.warn("error", { drops: drops + (issue ? 0 : 1), issue, error: error.message });
          if (issue) {
            setIssue(sandboxId, issue);
            return;
          }
          drops += 1;
          if (drops === EVENTS_DROPS_BEFORE_RECOVERY) void recover(false);
          else if (drops >= EVENTS_DROPS_BEFORE_RESTART) {
            drops = 0;
            void recover(true);
          }
        },
        onStateChange: (state) => {
          log.info(`state ${state}`);
          if (state !== "open") live = false;
          setLink(sandboxId, state);
        },
      },
      { maxDelayMs: EVENTS_MAX_RECONNECT_DELAY_MS },
    );
    function revive() {
      if (connection.state === "closed") setGeneration((value) => value + 1);
      else if (connection.state !== "open") connection.reconnect();
    }
    function checkAfterResume() {
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        if (disposed || live || useConnectionStore.getState().issues[sandboxId as string]) return;
        log.warn("no hello after foreground", { state: connection.state });
        drops = 0;
        void recover(true);
      }, EVENTS_RESUME_CHECK_MS);
    }
    let backgroundedAt: number | null = null;
    const appState = AppState.addEventListener("change", (state) => {
      if (state === "background") backgroundedAt ??= Date.now();
      if (state !== "active") return;
      const awayMs = backgroundedAt === null ? null : Date.now() - backgroundedAt;
      backgroundedAt = null;
      const kept = live && survivedBackground();
      log.info("foreground", { state: connection.state, live, awayMs, kept });
      if (kept) return;
      if (awayMs === null || connection.state === "closed") revive();
      else {
        live = false;
        if (awayMs < EVENTS_SUSPENDED_AFTER_MS) connection.reconnect();
        else void recover(false, true);
      }
      checkAfterResume();
    });
    const unsubscribeOnline = onlineManager.subscribe((online) => {
      log.info(online ? "device online" : "device offline");
      if (online) void recover(false);
    });
    return () => {
      disposed = true;
      if (resumeTimer) clearTimeout(resumeTimer);
      appState.remove();
      unsubscribeOnline();
      connection.close();
    };
  }, [sandboxId, client, queryClient, setLink, setIssue, generation, retryNonce]);

  return useSandboxLink();
}
