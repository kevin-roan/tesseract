import { resolveProjectChoice } from "@/features/chat/utils/project-choice";

const choice = { id: "tesseract", label: "Tesseract", sandboxId: "a" };

describe("resolveProjectChoice", () => {
  it("keeps a pick its machine still has, or whose projects have not loaded", () => {
    expect(resolveProjectChoice(choice, "a", [{ id: "tesseract", label: "Renamed" }])).toBe("tesseract");
    expect(resolveProjectChoice(choice, "a", [])).toBe("tesseract");
  });

  it("never carries an unchecked id to another machine", () => {
    expect(resolveProjectChoice(choice, "b", [])).toBeUndefined();
    expect(resolveProjectChoice(choice, "b", [{ id: "site", label: "Site" }])).toBeUndefined();
  });

  it("matches by name only when one project fits", () => {
    const mono = { id: "tesseract-monorepo", label: "Tesseract" };
    expect(resolveProjectChoice(choice, "b", [mono])).toBe("tesseract-monorepo");
    expect(resolveProjectChoice(choice, "b", [mono, { ...mono, id: "tesseract-2" }])).toBeUndefined();
  });

  it("remembers going without a project on that machine only", () => {
    const none = { id: null, label: null, sandboxId: "a" };
    expect(resolveProjectChoice(none, "a", [])).toBeNull();
    expect(resolveProjectChoice(none, "b", [])).toBeUndefined();
    expect(resolveProjectChoice(undefined, "a", [])).toBeUndefined();
  });
});
