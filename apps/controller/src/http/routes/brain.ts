import type { Hono } from "hono";
import { BrainContextQuerySchema, CreateBrainContextSchema, RefreshBrainContextSchema, routePatterns, UpdateBrainContextSchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { idParam, jsonBody, parseWith } from "../validation";

export function registerBrainRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { brain } = services;

  app.get(rest.brainContexts, (c) => c.json(brain.list(parseWith(BrainContextQuerySchema, c.req.query(), "query").projectId)));

  app.post(rest.brainContexts, async (c) => c.json(await brain.create(await jsonBody(c, CreateBrainContextSchema)), 201));

  app.get(rest.brainContext, (c) => c.json(brain.get(idParam(c, "brainContext"))));

  app.patch(rest.brainContext, async (c) => {
    const id = idParam(c, "brainContext");
    return c.json(brain.update(id, await jsonBody(c, UpdateBrainContextSchema)));
  });

  app.delete(rest.brainContext, (c) => c.json(brain.delete(idParam(c, "brainContext"))));

  app.post(rest.brainContextRefresh, async (c) => {
    const id = idParam(c, "brainContext");
    return c.json(await brain.refresh(id, await jsonBody(c, RefreshBrainContextSchema)), 202);
  });
}
