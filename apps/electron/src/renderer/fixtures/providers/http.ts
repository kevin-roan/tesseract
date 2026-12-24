import { routePatterns, type CreateProvider, type ProviderSelection, type RefreshProviders, type UpdateProvider } from "@tesseract/protocol";
import { isScenario } from "../scenario";
import { defineHttpFixtures, reply, type HttpFixtureRequest } from "../types";
import { providerFixture } from "./data";

/** `outdated`: a controller without providers. `providers-failed`: saving is refused. */
export const SCENARIOS = { outdated: "outdated", failed: "providers-failed" } as const;

const rest = routePatterns.rest;
const NOT_FOUND = { error: { code: "not_found", message: "Not found" } };
const CONFLICT = (message: string) => reply(409, { error: { code: "conflict", message } });

const guarded = (respond: (request: HttpFixtureRequest) => unknown) => (request: HttpFixtureRequest) => {
  if (isScenario(SCENARIOS.outdated)) return reply(404, NOT_FOUND);
  if (request.method !== "GET" && isScenario(SCENARIOS.failed)) return CONFLICT("The provider settings are read-only");
  return respond(request);
};

const known = (respond: (id: string, request: HttpFixtureRequest) => unknown) =>
  guarded((request) => (providerFixture.has(request.params[0]!) ? respond(request.params[0]!, request) : reply(404, NOT_FOUND)));

export default defineHttpFixtures([
  { method: "GET", path: rest.providers, respond: guarded(() => providerFixture.get()) },
  {
    method: "POST",
    path: rest.providers,
    respond: guarded(({ body }) => {
      const input = body as CreateProvider;
      return input.id && providerFixture.has(input.id) ? CONFLICT(`${input.id} is already in use`) : providerFixture.create(input);
    }),
  },
  { method: "PATCH", path: rest.provider, respond: known((id, { body }) => providerFixture.update(id, body as UpdateProvider)) },
  { method: "DELETE", path: rest.provider, respond: known((id) => providerFixture.remove(id)) },
  { method: "POST", path: rest.providersRefresh, respond: guarded(({ body }) => providerFixture.refresh((body as RefreshProviders).id)) },
  { method: "PUT", path: rest.providersDefault, respond: guarded(({ body }) => providerFixture.setDefault(body as ProviderSelection)) },
]);
