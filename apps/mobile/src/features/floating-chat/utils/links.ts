import type { CommandTarget } from "@/features/island/utils/state";

const SCHEME = "tesseract://sandbox";

/** Where a command's output opens in the full app, from a window that has no screens of its own. */
export const commandLink = (target: CommandTarget): string =>
  target.kind === "build"
    ? `${SCHEME}/builds/${encodeURIComponent(target.id)}`
    : `${SCHEME}/projects/${encodeURIComponent(target.projectId)}?process=${encodeURIComponent(target.id)}`;
