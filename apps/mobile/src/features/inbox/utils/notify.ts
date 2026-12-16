import { PushDataSchema, type PushData } from "@tesseract/protocol";

import { PUSH_DEVICE_NAME_MAX } from "./constants";

/** Pushes are only for when the app is in the background: while it is open, the screen already shows what happened. */
export const shouldPresent = (appState: string): boolean => appState !== "active";

export function parseNotificationData(data: unknown): PushData | null {
  const parsed = PushDataSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

export function pushDeviceName(name: string | null | undefined): string | null {
  const trimmed = name?.trim().slice(0, PUSH_DEVICE_NAME_MAX).trim();
  return trimmed ? trimmed : null;
}
