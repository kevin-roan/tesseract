import { sampleProviderSettings } from "@tesseract/protocol/fixtures";

import { defaultRows, pickedDefault } from "@/features/providers/utils/defaults";

const codex = { ...sampleProviderSettings, defaultSelection: { providerId: "codex-work", model: "gpt-6-sol", effort: "high" } };

describe("default for new chats", () => {
  it("offers enabled providers, and the models and efforts of the chosen one", () => {
    const rows = defaultRows(codex);
    expect(rows.map(({ id, value }) => [id, value])).toEqual([["provider", "Codex Work"], ["model", "GPT-6-Sol"], ["effort", "high"]]);
    expect(rows[0]!.options.map(({ id }) => id)).not.toContain("antigravity");
  });

  it("drops what the new pick doesn't have", () => {
    expect(pickedDefault(codex, "provider", "opencode")).toEqual({ providerId: "opencode", model: null, effort: null });
    expect(pickedDefault(codex, "model", "my-model")).toEqual({ providerId: "codex-work", model: "my-model", effort: null });
    expect(pickedDefault(codex, "effort", "*")).toEqual({ ...codex.defaultSelection, effort: null });
  });
});
