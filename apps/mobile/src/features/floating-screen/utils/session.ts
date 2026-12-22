import type { DesktopPageState } from "@tesseract/protocol";

import type { DesktopSession } from "@/features/remote-desktop/hooks/use-desktop-session";

import type { ScreenCover } from "../types";

/** What hides the picture: a spinner until there is a page, or why the session stopped. */
export function screenCover({ page, ended, note, badge }: Pick<DesktopSession, "ended" | "note" | "badge"> & { page: Pick<DesktopSession["page"], "url" | "error" | "connection"> }): ScreenCover | null {
  if (ended || page.error || page.connection === "disconnected") return { kind: "stopped", message: note ?? badge.label };
  return page.url ? null : { kind: "loading" };
}

export function pictureAspect(state: Pick<DesktopPageState, "width" | "height"> | null): number | null {
  const { width, height } = state ?? {};
  return width && height && width > 0 && height > 0 ? width / height : null;
}
