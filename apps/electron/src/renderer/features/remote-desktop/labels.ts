export const SHARING_LABELS = {
  viewing: (device: string, source: string) => `${device} is viewing “${source}”`,
  controlling: (device: string, source: string) => `${device} is controlling “${source}”`,
  revoke: "Revoke control",
  revokeFrom: (device: string) => `Revoke control from ${device}`,
  stop: "Stop sharing",
  region: "Screen sharing",
} as const;

export const APPROVAL_LABELS = {
  title: "Remote desktop request",
  view: (device: string) => `${device} wants to view this computer`,
  viewAndControl: (device: string) => `${device} wants to view and control this computer`,
  control: (device: string) => `${device} wants to control this computer`,
  controlWarning: "Control lets it move the mouse and type.",
  allowView: "Allow view",
  allowControl: "Allow control",
  keepViewing: "View only",
  deny: "Deny",
  expires: (seconds: number) => `Denies in ${seconds}s`,
  more: (count: number) => `${count} more waiting`,
} as const;
