import { describe, expect, it } from "vitest";
import { PREFERENCES_SECTIONS, preferencesSectionsFor } from "../../app/registry/preferences";
import type { SettingEntry } from "./model";
import { groupSections, searchSettings } from "./model";

const entry = (title: string): SettingEntry<string> => ({ title, target: title });
const PAGES: Record<string, SettingEntry<string>[]> = {
  claude: [entry("Accounts"), entry("Long-lived token"), entry("Token"), entry("Token")],
  "host-shell": [entry("Host token")],
};
const search = (query: string) =>
  searchSettings(PREFERENCES_SECTIONS, (id) => PAGES[id] ?? [], query).map(({ section, entries }) => [section.id, entries.map((item) => item.title)]);

describe("groupSections", () => {
  it("keeps every section in order and drops empty groups", () => {
    expect(groupSections(PREFERENCES_SECTIONS).map((group) => group.id)).toEqual(["general", "connections", "devices", "app"]);
    const all = preferencesSectionsFor(true);
    expect(groupSections(all).flatMap((group) => group.sections)).toEqual(all);
  });
});

describe("searchSettings", () => {
  it("finds settings by title, once each, and sections by keyword", () => {
    expect(search("TOKEN")).toEqual([
      ["claude", ["Long-lived token", "Token"]],
      ["connection", []],
      ["host-shell", ["Host token"]],
    ]);
    expect(search("dictation")).toEqual([["stt", []]]);
  });

  it("combines words of the section and the setting", () => {
    expect(search("claude long")).toEqual([["claude", ["Long-lived token"]]]);
    expect(search("nothing here")).toEqual([]);
    expect(search("  ")).toEqual([]);
  });
});
