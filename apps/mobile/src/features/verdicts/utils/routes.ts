import type { Href } from "expo-router";

export const VERDICTS_ROUTE = "/verdicts" as Href;

export const verdictRoute = (id: string): Href => `/verdicts/${encodeURIComponent(id)}` as Href;

export const RUN_IDS_SEPARATOR = ",";

export const newVerdictRoute = (runIds: readonly string[]): Href =>
  ({ pathname: "/verdicts/new", params: { runs: runIds.join(RUN_IDS_SEPARATOR) } }) as unknown as Href;

export const runIdsParam = (value: string | undefined): string[] =>
  [...new Set((value ?? "").split(RUN_IDS_SEPARATOR).map((id) => id.trim()).filter(Boolean))];
