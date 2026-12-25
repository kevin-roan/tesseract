import type { Context, Hono } from "hono";
import { LiveActivityPushTokenSchema, PushTokenSchema, RegisterLiveActivitySchema, RegisterPushDeviceSchema, routePatterns } from "@tesseract/protocol";
import type { Services } from "../../services";
import { bearerToken } from "../middleware/auth";
import { jsonBody, parseWith } from "../validation";

export function registerPushRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { push, liveActivity, claims } = services;
  /** The phone's device token, so its pushes end when that is revoked; null for the main token. */
  const authDeviceId = (c: Context) => claims.authenticate(bearerToken(c.req.header("authorization")) ?? "")?.id ?? null;

  app.get(rest.pushDevices, (c) => c.json(push.list()));

  app.post(rest.pushDevices, async (c) => c.json(push.register(await jsonBody(c, RegisterPushDeviceSchema), authDeviceId(c))));

  app.delete(rest.pushDevice, (c) => c.json(push.unregister(parseWith(PushTokenSchema, c.req.param("token"), "push token"))));

  app.get(rest.liveActivities, (c) => c.json(liveActivity.list()));

  app.post(rest.liveActivities, async (c) => c.json(liveActivity.register(await jsonBody(c, RegisterLiveActivitySchema), authDeviceId(c))));

  app.delete(rest.liveActivity, (c) =>
    c.json(liveActivity.unregister(parseWith(LiveActivityPushTokenSchema, c.req.param("token"), "live activity token"))),
  );
}
