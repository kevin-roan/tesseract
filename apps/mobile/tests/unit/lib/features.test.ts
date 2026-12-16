import { isFeatureEnabled, parseFeatures, sandboxFeature } from "@/lib/features";

describe("feature flags", () => {
  it("reads a comma list and ignores unknown names", () => {
    expect([...parseFeatures(" Sandbox , other")]).toEqual(["sandbox"]);
    expect(parseFeatures("").size).toBe(0);
    expect(parseFeatures(undefined).size).toBe(0);
  });

  it("keeps the sandbox off by default", () => {
    expect(isFeatureEnabled("sandbox")).toBe(false);
    expect(sandboxFeature("host")).toBe(false);
    expect(sandboxFeature(undefined)).toBe(false);
  });

  it("turns the sandbox on from the env list or for a paired sandbox", () => {
    const on = parseFeatures("sandbox");
    expect(isFeatureEnabled("sandbox", on)).toBe(true);
    expect(sandboxFeature("host", on)).toBe(true);
    expect(sandboxFeature("sandbox")).toBe(true);
  });
});
