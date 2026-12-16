import { describe, expect, it } from "vitest";
import { workspaceAccountIds, workspaceAccounts } from "./accounts";

describe("host workspace Claude accounts", () => {
  it("mirrors the sandbox's extra accounts as name=path and skips missing dirs", () => {
    const exists = (path: string) => path !== "/home/me/.claude-gone";
    expect(workspaceAccounts("personal gone work=/data/work", "/home/me", exists)).toBe("personal=/home/me/.claude-personal,work=/data/work");
    expect(workspaceAccounts("../bad", "/home/me", exists)).toBe("");
  });

  it("lets the controller find the signed-in accounts itself when the setting is empty or auto", () => {
    expect(workspaceAccounts(undefined, "/home/me")).toBe("auto");
    expect(workspaceAccounts("", "/home/me")).toBe("auto");
    expect(workspaceAccounts(" Auto ", "/home/me")).toBe("auto");
    expect(workspaceAccountIds("auto")).toBeNull();
  });

  it("derives the controller's account ids", () => {
    expect(workspaceAccountIds("personal=/home/me/.claude-personal,work=/data/work")).toEqual(["claude", "claude-personal", "claude-work"]);
    expect(workspaceAccountIds("")).toEqual(["claude"]);
  });
});
