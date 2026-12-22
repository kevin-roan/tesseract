import type { PairedHost } from "@/features/host-shell/types";

import type { DesktopSurface } from "../types";

export const desktopKeys = {
  root: ["desktop"] as const,
  status: ({ baseUrl, addedAt }: PairedHost) => ["host", baseUrl, addedAt, "desktop"] as const,
  page: ({ baseUrl, addedAt }: PairedHost, source: string, viewOnly: boolean, surface: DesktopSurface) =>
    ["host", baseUrl, addedAt, "desktop-page", source, viewOnly, surface] as const,
};
