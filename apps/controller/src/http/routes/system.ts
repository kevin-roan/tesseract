import type { Context, Hono } from "hono";
import { getConnInfo } from "hono/bun";
import {
  ClaudeImportSchema,
  CloseDisplayWindowSchema,
  CopyClaudeSessionSchema,
  DeleteSessionsSchema,
  SetClaudeTokenSchema,
  SetDefaultClaudeAccountSchema,
  PROTOCOL_VERSION,
  routePatterns,
  SessionsQuerySchema,
  StatusEventInputSchema,
  UsageQuerySchema,
  type Health,
} from "@tesseract/protocol";
import { notFound } from "../../core/errors";
import { nowIso } from "../../core/time";
import { readLocalSandboxId } from "../../host/local-sandbox";
import type { Services } from "../../services";
import { jsonBody, optionalJsonBody, parseWith, projectFilter } from "../validation";

function remoteAddress(c: Context): { address: string; port: number } | null {
  try {
    const { address, port } = getConnInfo(c).remote;
    return address && port !== undefined ? { address, port } : null;
  } catch {
    return null;
  }
}

export function registerSystemRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;

  app.get(rest.health, (c) => {
    const health: Health = {
      ok: true,
      version: services.version,
      protocolVersion: PROTOCOL_VERSION,
      sandboxId: services.config.sandboxId,
      runtime: services.config.runtime,
      service: services.claims.service,
      name: services.claims.name,
    };
    const localSandbox = readLocalSandboxId(services.config.localSandboxEnvFile);
    if (localSandbox) health.localSandbox = localSandbox;
    return c.json(health);
  });

  app.post(rest.authTicket, (c) => c.json(services.tickets.issue()));

  app.get(rest.status, async (c) => c.json(await services.status.status()));

  app.get(rest.context, (c) => c.json(services.context()));

  app.get(rest.identity, async (c) =>
    c.json(await services.identity.identity({ headers: c.req.raw.headers, remote: remoteAddress(c) })),
  );

  app.get(rest.claudeAuth, (c) => c.json(services.claudeAuth.status()));

  app.post(rest.claudeImport, async (c) => c.json(services.claudeAuth.import(await jsonBody(c, ClaudeImportSchema))));

  app.get(rest.claudeAccounts, (c) => c.json(services.claudeAccounts.list()));

  app.get(rest.claudeLimits, async (c) => c.json(await services.claudeLimits.limits()));

  app.get(rest.claudeCommands, (c) => c.json(services.claudeCommands.list(projectFilter(c))));

  app.get(rest.opencodeModels, async (c) => c.json(await services.opencodeModels.list()));

  app.put(rest.claudeDefaultAccount, async (c) =>
    c.json(services.claudeAccounts.setDefault((await jsonBody(c, SetDefaultClaudeAccountSchema)).accountId)),
  );

  app.put(rest.claudeToken, async (c) => c.json(services.claudeAccounts.setToken((await jsonBody(c, SetClaudeTokenSchema)).token)));

  app.delete(rest.claudeToken, (c) => c.json(services.claudeAccounts.clearToken()));

  app.get(rest.ports, async (c) => c.json(await services.ports.list()));

  app.get(rest.usage, async (c) => c.json(await services.usage.usage(parseWith(UsageQuerySchema, c.req.query(), "query"))));

  app.get(rest.sessions, async (c) => c.json(await services.usage.sessions(parseWith(SessionsQuerySchema, c.req.query(), "query"))));

  app.get(rest.sessionMessages, async (c) => {
    const conversation = await services.usage.messages(c.req.param("id") ?? "");
    if (!conversation) throw notFound("No conversation with that id");
    return c.json(conversation);
  });

  app.post(rest.sessionCopy, async (c) =>
    c.json(services.claudeAccounts.copySession(c.req.param("id") ?? "", (await jsonBody(c, CopyClaudeSessionSchema)).accountId)),
  );

  app.post(rest.sessionsDelete, async (c) => c.json(await services.sessions.delete(await jsonBody(c, DeleteSessionsSchema))));

  app.get(rest.display, async (c) => c.json(await services.display.status()));

  app.get(rest.displayBrowser, async (c) => c.json(await services.browser.status()));

  app.get(rest.displayWindows, async (c) => c.json(await services.display.windows()));

  app.post(rest.displayWindowActivate, async (c) => {
    await services.display.activateWindow(c.req.param("id") ?? "");
    return c.body(null, 204);
  });

  app.post(rest.displayWindowClose, async (c) => {
    const body = await optionalJsonBody(c, CloseDisplayWindowSchema, {});
    await services.display.closeWindow(c.req.param("id") ?? "", body.force ?? false);
    return c.body(null, 204);
  });

  app.get(rest.displayScreenshot, async (c) => {
    const png = await services.display.screenshot();
    return c.body(png as Uint8Array<ArrayBuffer>, 200, { "Content-Type": "image/png", "Cache-Control": "no-store" });
  });

  app.post(rest.events, async (c) => {
    const input = await jsonBody(c, StatusEventInputSchema);
    services.hub.publish({ type: "status", event: { ...input, ts: nowIso() } });
    return c.body(null, 202);
  });
}
