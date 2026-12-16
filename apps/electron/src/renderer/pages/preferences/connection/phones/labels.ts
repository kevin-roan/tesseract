import type { ClaimService } from "@tesseract/protocol";

export const PHONES_LABELS = {
  title: "Phones",
  description: "Phones that connected by signing in with the same account instead of a QR code. Forget one to make it pair again.",
  empty: "No phone has connected with your account yet",
  forget: "Forget",
  forgotten: (name: string) => `Forgot ${name}`,
  forgetFailed: (error: string) => `Couldn't forget the phone: ${error}`,
  loadFailed: (error: string) => `Couldn't load the phones: ${error}`,
  services: { sandbox: "Sandbox", "host-shell": "Host shell", "host-workspace": "This computer" } satisfies Record<ClaimService, string>,
  lastUsed: (when: string) => `last used ${when}`,
  neverUsed: "not used yet",
  separator: " · ",
  http: (status: number) => `HTTP ${status}`,
} as const;
