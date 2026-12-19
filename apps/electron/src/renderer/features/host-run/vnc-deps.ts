import type { TesseractClient } from "@tesseract/client";
import { wsPaths } from "@tesseract/protocol";
import { describeError, isUnauthorizedError } from "../../app/connection";
import { createNoVncRfb } from "../display/vnc/rfb";
import type { SessionDeps } from "../display/vnc/session";
import { toDisplayStatus } from "./model";

/** The host daemon streams its own screen: same noVNC session, host endpoints, a fresh single-use ticket per connection. */
export function hostSessionDepsFor(client: TesseractClient | null): SessionDeps | null {
  if (!client) return null;
  return {
    fetchStatus: async (signal) => toDisplayStatus(await client.hostDisplay({ signal })),
    createTicket: async (signal) => (await client.createTicket({ signal })).ticket,
    openChannel: (ticket) => client.wsUrl(wsPaths.hostDisplayVnc(), ticket),
    createRfb: createNoVncRfb,
    isAuthError: isUnauthorizedError,
    describeError,
  };
}
