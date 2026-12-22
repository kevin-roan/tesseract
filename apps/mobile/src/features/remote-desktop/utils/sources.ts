import type { DesktopSource, DesktopStatus } from "@tesseract/protocol";

import type { DesktopNotice, DesktopSections } from "../types";
import { DESKTOP_COPY } from "./content";

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/** Screens with the primary first, windows grouped by app then title (the publisher's order shifts with focus). */
export function groupSources(sources: readonly DesktopSource[]): DesktopSections {
  const screens = sources
    .filter((source) => source.kind === "screen")
    .sort((a, b) => Number(b.primary) - Number(a.primary) || byName(a.name, b.name));
  const windows = sources
    .filter((source) => source.kind === "window")
    .sort((a, b) => byName(a.appName ?? a.name, b.appName ?? b.name) || byName(a.name, b.name));
  return { screens, windows };
}

export function sourceSize(source: Pick<DesktopSource, "width" | "height">): string | null {
  return source.width && source.height ? `${source.width}×${source.height}` : null;
}

export function sourceMeta(source: DesktopSource): string {
  const app = source.kind === "window" && source.appName && source.appName !== source.name ? source.appName : null;
  return [app, sourceSize(source), source.primary ? DESKTOP_COPY.primary : null].filter(Boolean).join(" · ");
}

export function windowsListed(status: DesktopStatus | undefined): boolean {
  return status?.publisher?.capabilities.windows ?? true;
}

/** The Machine tab tile's subtitle: the counts when sharing works, else why not. */
export function desktopSubtitle(status: DesktopStatus | undefined): string | undefined {
  if (!status) return undefined;
  if (!status.publisher) return DESKTOP_COPY.offlineTitle;
  if (status.publisher.policy === "off") return DESKTOP_COPY.offTitle;
  if (!status.available) return status.reason ?? DESKTOP_COPY.offlineTitle;
  const { screens, windows } = groupSources(status.sources);
  return windowsListed(status) ? DESKTOP_COPY.count(screens.length, windows.length) : DESKTOP_COPY.screensOnly(screens.length);
}

/** What the sources screen explains above the list, most blocking first. */
export function desktopNotices(status: DesktopStatus | undefined): DesktopNotice[] {
  if (!status) return [];
  const publisher = status.publisher;
  if (!publisher) return [{ id: "offline", tone: "warning", title: DESKTOP_COPY.offlineTitle, message: DESKTOP_COPY.offline }];
  if (publisher.policy === "off") return [{ id: "off", tone: "warning", title: DESKTOP_COPY.offTitle, message: DESKTOP_COPY.off }];
  const notices: DesktopNotice[] = [];
  const { capabilities } = publisher;
  if (!capabilities.capture) {
    notices.push({ id: "capture", tone: "danger", title: DESKTOP_COPY.captureTitle, message: capabilities.captureReason ?? DESKTOP_COPY.capture });
  } else if (!status.available) {
    notices.push({ id: "unavailable", tone: "warning", message: status.reason ?? DESKTOP_COPY.offline });
  }
  if (!capabilities.windows) notices.push({ id: "wayland", tone: "info", title: DESKTOP_COPY.waylandTitle, message: DESKTOP_COPY.wayland });
  if (!capabilities.input && capabilities.inputReason) {
    notices.push({ id: "input", tone: "neutral", title: DESKTOP_COPY.inputTitle, message: capabilities.inputReason });
  }
  return notices;
}

export function policyFootnote(status: DesktopStatus | undefined): string | undefined {
  switch (status?.publisher?.policy) {
    case "ask":
      return DESKTOP_COPY.policyAsk;
    case "view":
      return DESKTOP_COPY.policyView;
    case "control":
      return DESKTOP_COPY.policyControl;
    default:
      return undefined;
  }
}

export const canOpenSources = (status: DesktopStatus | undefined): boolean =>
  Boolean(status?.available && status.publisher?.capabilities.capture);
