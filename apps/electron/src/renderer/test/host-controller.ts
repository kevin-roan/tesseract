import { restPaths } from "@tesseract/protocol";
import { sampleHealth } from "@tesseract/protocol/fixtures";
import { httpFixtures } from "../fixtures/registry";
import type { HttpFixtureRoute } from "../fixtures/types";

/** The fixture controller answers as direct access (`runtime: "host"`) instead of a sandbox until the returned call. */
export function serveHostController(): () => void {
  const route: HttpFixtureRoute = { method: "GET", path: restPaths.health(), respond: () => ({ ...sampleHealth, runtime: "host" }) };
  httpFixtures.unshift(route);
  return () => {
    const index = httpFixtures.indexOf(route);
    if (index !== -1) httpFixtures.splice(index, 1);
  };
}
