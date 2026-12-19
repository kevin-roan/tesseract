import type { TesseractClient } from "@tesseract/client";
import { uiPaths } from "@tesseract/protocol";

export const HOST_DISPLAY_COPY = {
  title: "Host display",
  unavailable: "The host display is not available.",
} as const;

export async function hostDisplayPageUrl(client: TesseractClient): Promise<string> {
  const [display, { ticket }] = await Promise.all([client.hostDisplay(), client.createTicket()]);
  if (!display.available || !display.vnc.available) throw new Error(display.reason ?? HOST_DISPLAY_COPY.unavailable);
  return client.httpUrl(uiPaths.vnc({ ticket, password: display.password ?? null }));
}
