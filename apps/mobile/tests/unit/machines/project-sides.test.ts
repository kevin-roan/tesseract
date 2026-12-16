import type { Project } from "@tesseract/protocol";

import { mergedProjects, projectSide } from "@/features/machines/utils/project-sides";

const project = (id: string, runtime: "sandbox" | "host") => ({ id, name: id, runtime }) as Project;

describe("projectSide", () => {
  it("keeps the remembered side while the project is there", () => {
    expect(projectSide("sandbox", "host", { sandbox: true, host: true })).toBe("sandbox");
    expect(projectSide("sandbox", "host", { sandbox: false, host: true })).toBe("host");
  });

  it("uses the active side, else the side that has it", () => {
    expect(projectSide(undefined, "host", { sandbox: true, host: true })).toBe("host");
    expect(projectSide(undefined, "host", { sandbox: true, host: false })).toBe("sandbox");
  });
});

describe("mergedProjects", () => {
  it("lists every project once, each from the side it runs on", () => {
    const host = [project("a", "host"), project("b", "host")];
    const sandbox = [project("b", "sandbox"), project("c", "sandbox")];
    const sides: Record<string, "sandbox" | "host"> = { a: "host", b: "sandbox", c: "sandbox" };
    expect(mergedProjects(host, sandbox, (id) => sides[id] ?? "host", "host").map(({ id, runtime }) => [id, runtime])).toEqual([
      ["a", "host"],
      ["b", "sandbox"],
      ["c", "sandbox"],
    ]);
  });
});
