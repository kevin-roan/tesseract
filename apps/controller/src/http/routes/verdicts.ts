import type { Hono } from "hono";
import { CreateVerdictSchema, routePatterns, UpdateVerdictSchema, VerdictQuerySchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { idParam, jsonBody, parseWith } from "../validation";

export function registerVerdictRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { verdicts } = services;

  app.get(rest.verdicts, (c) => c.json(verdicts.list(parseWith(VerdictQuerySchema, c.req.query(), "query"))));

  app.post(rest.verdicts, async (c) => c.json(verdicts.create(await jsonBody(c, CreateVerdictSchema)), 201));

  app.get(rest.verdict, (c) => c.json(verdicts.get(idParam(c, "verdict"))));

  app.patch(rest.verdict, async (c) => {
    const id = idParam(c, "verdict");
    return c.json(verdicts.update(id, await jsonBody(c, UpdateVerdictSchema)));
  });

  app.delete(rest.verdict, (c) => c.json(verdicts.delete(idParam(c, "verdict"))));

  app.post(rest.verdictCancel, (c) => c.json(verdicts.cancel(idParam(c, "verdict"))));

  app.post(rest.verdictRun, (c) => c.json(verdicts.run(idParam(c, "verdict"))));

  app.post(rest.verdictRetry, (c) => c.json(verdicts.retry(idParam(c, "verdict"))));
}
