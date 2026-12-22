import { AgentRunIdSchema } from "@tesseract/protocol";

import type { IslandAction, IslandActionKind, IslandAttach } from "@/modules/tesseract-island";

/** Actions a link may ask for; the rest only come from the native module, so a web page cannot send or answer. */
const ROUTE_KINDS: readonly IslandActionKind[] = ["capture", "open", "share", "chat"];
const ATTACH_KINDS: readonly IslandAttach[] = ["photos", "camera", "files", "voice"];

/** Two identical messages this close together are one tap seen by both the listener and the queue. */
const REPEAT_WINDOW_MS = 2_000;
const CLAIMED_LIMIT = 200;

export type IslandRouteParams = { runId?: string | undefined; attach?: string | undefined };

export function isIslandAttach(value: string | undefined): value is IslandAttach {
  return value !== undefined && (ATTACH_KINDS as readonly string[]).includes(value);
}

/** `tesseract://island/<action>` and `tesseract://island/run/<id>` become the same actions the native side emits. */
export function actionFromRoute(action: string | undefined, { runId, attach }: IslandRouteParams = {}): IslandAction | null {
  if (action === "run") return runId ? { action: "open", runId } : { action: "open" };
  if (action === "chat") {
    return {
      action,
      ...(AgentRunIdSchema.safeParse(runId).success ? { runId } : {}),
      ...(isIslandAttach(attach) ? { attach } : {}),
    };
  }
  if (action === undefined || !(ROUTE_KINDS as readonly string[]).includes(action)) return null;
  return { action: action as IslandActionKind };
}

const claimed = new Map<string, number>();

/** True the first time an action is seen. The rest of the kinds are harmless to repeat, so only messages are checked. */
export function claimAction(action: IslandAction, now = Date.now()): boolean {
  if (!action.id && action.action !== "ask" && action.action !== "answer") return true;
  const key = action.id ?? JSON.stringify([action.action, action.text, action.uris, action.runId, action.questionId, action.answer]);
  const seenAt = claimed.get(key);
  if (seenAt !== undefined && (action.id || now - seenAt < REPEAT_WINDOW_MS)) return false;
  claimed.delete(key);
  claimed.set(key, now);
  if (claimed.size > CLAIMED_LIMIT) claimed.delete(claimed.keys().next().value as string);
  return true;
}
