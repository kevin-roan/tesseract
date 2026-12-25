export type PairedHost = {
  name: string;
  baseUrl: string;
  addedAt: string;
};

export type HostIssue = "unauthorized" | "incompatible" | "outdated";

export type HostScreenMode = "loading" | "setup" | "paired";

export type HostDeviceKind = "android" | "ios";

export type HostScreenTarget = { kind: HostDeviceKind; serial?: string };

/** Where a device page is shown; each one loads its own URL, since a URL carries a single-use ticket. */
export type DeviceSurface = "screen" | "float";
