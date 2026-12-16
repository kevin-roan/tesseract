import type { Context, Hono } from "hono";
import { getConnInfo } from "hono/bun";
import { routePatterns } from "@tesseract/protocol";
import { parseClaimBody } from "../../auth/device-claims";
import type { TailnetRemote } from "../../auth/tailnet-identity";
import { forbidden } from "../../core/errors";
import type { Services } from "../../services";
import { isAuthorized } from "../middleware/auth";

function remote(c: Context): TailnetRemote | null {
  try {
    const { address, port } = getConnInfo(c).remote;
    return address && port !== undefined ? { address, port } : null;
  } catch {
    return null;
  }
}

function requireMainToken(c: Context, token: string): void {
  if (!isAuthorized(c.req.header("authorization"), token)) throw forbidden("Only the controller's main token can manage device tokens");
}

export function registerAuthRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;

  app.post(rest.authClaim, async (c) => {
    const peer = remote(c);
    services.claims.admit(peer?.address ?? null);
    const request = parseClaimBody(await c.req.text());
    return c.json(await services.claims.claim(request, peer));
  });

  app.get(rest.authDevices, (c) => {
    requireMainToken(c, services.token);
    return c.json(services.claims.list());
  });

  app.delete(rest.authDevice, (c) => {
    requireMainToken(c, services.token);
    services.claims.revoke(c.req.param("id") ?? "");
    return c.body(null, 204);
  });
}
