import { describe, expect, it } from "vitest";
import { controlByte } from "./control-byte";

describe("controlByte", () => {
  it("is the control character of Ctrl+letter", () => {
    expect(controlByte("Ctrl+N", "linux")).toBe("\x0e");
    expect(controlByte("CmdOrCtrl+B", "linux")).toBe("\x02");
  });

  it("is nothing for other strokes", () => {
    for (const stroke of ["", "Alt+N", "Ctrl+Shift+N", "Ctrl+Space", "F5"]) expect(controlByte(stroke, "linux")).toBeNull();
    expect(controlByte("CmdOrCtrl+B", "darwin")).toBeNull();
  });
});
