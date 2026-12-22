export type PairedHost = {
  name: string;
  baseUrl: string;
  addedAt: string;
};

export type HostIssue = "unauthorized" | "incompatible" | "outdated";

export type HostScreenMode = "loading" | "setup" | "paired";

export type HostDeviceKind = "android" | "ios";

export type HostScreenTarget = { kind: HostDeviceKind; serial?: string };
