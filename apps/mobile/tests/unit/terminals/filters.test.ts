import type { TerminalInfo } from "@tesseract/protocol";

import { ALL_TERMINALS, filterTerminals, launchFilter, terminalFilters } from "@/features/terminals/utils/filters";

const terminal = (id: string, projectId: string | null) => ({ id, projectId }) as TerminalInfo;
const name = (id: string | null) => (id ? id.toUpperCase() : null);
const list = [terminal("1", "app"), terminal("2", null), terminal("3", "app")];

describe("terminal filters", () => {
  it("offers a pill per project only when there is something to split", () => {
    expect(terminalFilters([terminal("1", "app")], name)).toEqual([]);
    expect(terminalFilters(list, name).map(({ label, count }) => `${label} ${count}`)).toEqual(["All 3", "APP 2", "No project 1"]);
  });

  it("filters and opens new sessions in the filtered project", () => {
    expect(filterTerminals(list, ALL_TERMINALS)).toHaveLength(3);
    expect(filterTerminals(list, "app").map(({ id }) => id)).toEqual(["1", "3"]);
    expect(filterTerminals(list, "-").map(({ id }) => id)).toEqual(["2"]);
    expect(launchFilter("app")).toBe("app");
    expect(launchFilter("-")).toBeUndefined();
    expect(launchFilter(ALL_TERMINALS)).toBeUndefined();
  });
});
