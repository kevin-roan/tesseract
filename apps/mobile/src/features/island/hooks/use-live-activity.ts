import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

import { useFloatingChatStore } from "@/features/floating-chat/store/floating-chat-store";
import { useSandboxClient } from "@/features/sandbox/hooks/use-sandbox-client";

import {
  addPushTokenListener,
  currentActivityId,
  endActivity,
  isIslandAvailable,
  startActivity,
  updateActivity,
  type IslandPushToken,
  type IslandState,
} from "@/modules/tesseract-island";

import { registerActivityToken, reportIslandError, withdrawActivityToken } from "../api/live-activity";
import { ACTIVITY_END_GRACE_MS, ACTIVITY_UPDATE_THROTTLE_MS } from "../utils/constants";
import { hasLiveWork, stateSignature } from "../utils/state";

const ANDROID_NOTIFICATION_PERMISSION_API = 33;

async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS !== "android" || Number(Platform.Version) < ANDROID_NOTIFICATION_PERMISSION_API) return true;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/**
 * Mirrors the derived island state into the Live Activity (iOS) or ongoing notification (Android). It stays up while
 * something runs, or while the floating chat is minimized into it.
 */
export function useLiveActivity(state: IslandState, enabled = true): void {
  const { sandbox, client } = useSandboxClient();
  const sandboxId = sandbox?.id ?? null;
  const sandboxRef = useRef(sandboxId);
  const signature = stateSignature(state);
  const pinned = useFloatingChatStore((store) => store.pinned);
  const live = enabled && (pinned || hasLiveWork(state));
  const wasPinnedRef = useRef(pinned);
  const pinnedRef = useRef(pinned);
  const tokenRef = useRef<IslandPushToken | null>(null);
  const starterRef = useRef<IslandPushToken | null>(null);
  const stateRef = useRef(state);
  const lastSentRef = useRef<string | null>(null);
  const lastSentAtRef = useRef(0);
  const updateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permissionRef = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const unpinned = wasPinnedRef.current && !pinned;
    wasPinnedRef.current = pinned;
    if (!isIslandAvailable()) return;
    const clearTimers = () => {
      if (updateTimer.current) clearTimeout(updateTimer.current);
      if (endTimer.current) clearTimeout(endTimer.current);
      updateTimer.current = null;
      endTimer.current = null;
    };

    const send = () => {
      updateTimer.current = null;
      const next = stateRef.current;
      const nextSignature = stateSignature(next);
      if (nextSignature === lastSentRef.current) return;
      lastSentRef.current = nextSignature;
      lastSentAtRef.current = Date.now();
      const active = currentActivityId() !== null;
      const promise = active
        ? updateActivity(next)
        : (permissionRef.current ??= ensureNotificationPermission()).then((granted) => (granted ? startActivity(next) : null));
      promise.catch(reportIslandError);
    };

    if (live) {
      if (endTimer.current) {
        clearTimeout(endTimer.current);
        endTimer.current = null;
      }
      if (updateTimer.current) return;
      const wait = Math.max(0, lastSentAtRef.current + ACTIVITY_UPDATE_THROTTLE_MS - Date.now());
      updateTimer.current = setTimeout(send, wait);
      return;
    }

    if (currentActivityId() === null) return;
    if (!enabled || unpinned) {
      clearTimers();
      lastSentRef.current = null;
      endActivity().catch(reportIslandError);
      return;
    }
    if (updateTimer.current) {
      clearTimeout(updateTimer.current);
      updateTimer.current = null;
    }
    if (endTimer.current) return;
    updateActivity(stateRef.current).catch(reportIslandError);
    endTimer.current = setTimeout(() => {
      endTimer.current = null;
      lastSentRef.current = null;
      endActivity().catch(reportIslandError);
    }, ACTIVITY_END_GRACE_MS);

    return () => {
      if (!live) return;
      clearTimers();
    };
  }, [signature, live, enabled, pinned]);

  /** A new activity gets a new push token, which the listener below hands to the sandbox now active. */
  useEffect(() => {
    if (sandboxRef.current === sandboxId) return;
    sandboxRef.current = sandboxId;
    if (!isIslandAvailable() || currentActivityId() === null) return;
    if (updateTimer.current) clearTimeout(updateTimer.current);
    if (endTimer.current) clearTimeout(endTimer.current);
    updateTimer.current = null;
    endTimer.current = null;
    lastSentAtRef.current = Date.now();
    if (live) {
      lastSentRef.current = stateSignature(stateRef.current);
      startActivity(stateRef.current).catch(reportIslandError);
    } else {
      lastSentRef.current = null;
      endActivity().catch(reportIslandError);
    }
  }, [sandboxId, live]);

  /** iOS hands out the push-to-start token once per launch, so it is kept for when the setting or the computer changes. */
  useEffect(() => {
    if (!client || !isIslandAvailable()) return;
    const sync = (event: IslandPushToken) => {
      if (enabled) registerActivityToken(client, event, pinnedRef.current);
      else void withdrawActivityToken(event.token);
    };
    if (starterRef.current) sync(starterRef.current);
    if (!enabled && tokenRef.current) {
      sync(tokenRef.current);
      tokenRef.current = null;
    }
    const subscription = addPushTokenListener((event: IslandPushToken) => {
      if (event.kind === "push-to-start") starterRef.current = event;
      else if (enabled) tokenRef.current = event;
      sync(event);
    });
    return () => subscription.remove();
  }, [client, enabled]);

  /**
   * The computer ends activities with nothing left to show, so it has to know which ones to leave up. Unpinning is told
   * even when the activity is gone, or the computer would go on updating it instead of starting the next one.
   */
  useEffect(() => {
    if (pinnedRef.current === pinned) return;
    pinnedRef.current = pinned;
    if (client && tokenRef.current) registerActivityToken(client, tokenRef.current, pinned);
  }, [client, pinned]);
}
