import type { Context, Hono } from "hono";
import { CreateProviderSchema, ProviderIdSchema, ProviderSelectionSchema, RefreshProvidersSchema, routePatterns, UpdateProviderSchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { jsonBody, optionalJsonBody, parseWith } from "../validation";

const providerId = (c: Context) => parseWith(ProviderIdSchema, c.req.param("id"), "provider id");

export function registerProviderRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { providers } = services;

  app.get(rest.providers, (c) => c.json(providers.list()));

  app.post(rest.providers, async (c) => c.json(providers.create(await jsonBody(c, CreateProviderSchema)), 201));

  app.post(rest.providersRefresh, async (c) => c.json(await providers.refresh((await optionalJsonBody(c, RefreshProvidersSchema, {})).id)));

  app.put(rest.providersDefault, async (c) => c.json(providers.setDefault(await jsonBody(c, ProviderSelectionSchema))));

  app.patch(rest.provider, async (c) => c.json(providers.update(providerId(c), await jsonBody(c, UpdateProviderSchema))));

  app.delete(rest.provider, (c) => c.json(providers.remove(providerId(c))));
}
