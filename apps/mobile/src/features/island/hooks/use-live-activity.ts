import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";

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
 * Mirrors the derived island state into the Live Activity (iOS) or ongoing notification (Android). It is only up while
 * something runs.
 */
export function useLiveActivity(state: IslandState, enabled = true): void {
  const { sandbox, client } = useSandboxClient();
  const sandboxId = sandbox?.id ?? null;
  const sandboxRef = useRef(sandboxId);
  const signature = stateSignature(state);
  const live = enabled && hasLiveWork(state);
  const liveRef = useRef(live);
  /** Work was seen since launch, so an empty state means it ended rather than that it has not loaded. */
  const wasLiveRef = useRef(false);
  const tokenRef = useRef<IslandPushToken | null>(null);
  const starterRef = useRef<IslandPushToken | null>(null);
  const stateRef = useRef(state);
  const lastSentRef = useRef<string | null>(null);
  const lastSentAtRef = useRef(0);
  const updateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const permissionRef = useRef<Promise<boolean> | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    liveRef.current = live;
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
        : (permissionRef.current ??= ensureNotificationPermission()).then((granted) => (granted ? startActivity(next) : null)).then(() => {
            // The work ended while the activity was starting.
            if (!liveRef.current) return endActivity();
          });
      promise.catch((error) => {
        if (lastSentRef.current === nextSignature) lastSentRef.current = null;
        reportIslandError(error);
      });
    };

    if (live) {
      wasLiveRef.current = true;
      if (endTimer.current) {
        clearTimeout(endTimer.current);
        endTimer.current = null;
      }
      if (updateTimer.current) return;
      const wait = Math.max(0, lastSentAtRef.current + ACTIVITY_UPDATE_THROTTLE_MS - Date.now());
      updateTimer.current = setTimeout(send, wait);
      return;
    }

    if (updateTimer.current) {
      clearTimeout(updateTimer.current);
      updateTimer.current = null;
    }
    if (currentActivityId() === null) {
      lastSentRef.current = null;
      return;
    }
    if (!enabled || wasLiveRef.current) {
      // At once: the app may be suspended before a timer fires, which would leave an empty island up.
      clearTimers();
      wasLiveRef.current = false;
      lastSentRef.current = null;
      endActivity().catch(reportIslandError);
      return;
    }
    // Left over from before this launch: the state gets time to load.
    if (endTimer.current) return;
    endTimer.current = setTimeout(() => {
      endTimer.current = null;
      lastSentRef.current = null;
      endActivity().catch(reportIslandError);
    }, ACTIVITY_END_GRACE_MS);
  }, [signature, live, enabled, retry]);

  /** iOS only starts an activity while the app is in front, so one that failed is tried again on return. */
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status === "active" && lastSentRef.current === null) setRetry((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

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
      if (enabled) registerActivityToken(client, event);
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
    // The computer drops a token that is not renewed, and iOS does not hand this one out again.
    const resume = AppState.addEventListener("change", (status) => {
      if (status === "active" && starterRef.current) sync(starterRef.current);
    });
    return () => {
      subscription.remove();
      resume.remove();
    };
  }, [client, enabled]);
}
