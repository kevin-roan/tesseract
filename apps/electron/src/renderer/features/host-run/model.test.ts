import { describe, expect, it } from "vitest";
import { availableActions, buildRequest, isRunActive, appendTail, logsText, parseArgs, splitArgs, toDisplayStatus } from "./model";

const row = (id: number, name: string, value = "") => ({ id, name, value });

describe("buildRequest", () => {
  it("builds defines and args, skipping blank rows", () => {
    expect(
      buildRequest({ folder: " /app ", defines: [row(1, "API_BASE_URL", "http://x/api"), row(2, "")], args: " --a  --b " }),
    ).toEqual({ folder: "/app", dartDefines: { API_BASE_URL: "http://x/api" }, args: ["--a", "--b"] });
  });

  it("keeps = and spaces inside a value", () => {
    expect(buildRequest({ folder: "/a", defines: [row(1, "Q", "a=b c")], args: "" })).toMatchObject({ dartDefines: { Q: "a=b c" } });
  });

  it("rejects a missing folder, bad and duplicate names", () => {
    expect(typeof buildRequest({ folder: " ", defines: [], args: "" })).toBe("string");
    expect(buildRequest({ folder: "/a", defines: [row(1, "1x")], args: "" })).toContain("1x");
    expect(buildRequest({ folder: "/a", defines: [row(1, "A"), row(2, "A")], args: "" })).toContain("twice");
  });
});

describe("parseArgs", () => {
  it("groups quoted words and handles escapes", () => {
    expect(parseArgs(`--flavor "my app" 'a b' c\\ d ""`)).toEqual(["--flavor", "my app", "a b", "c d", ""]);
    expect(parseArgs(`"say \\"hi\\""`)).toEqual(['say "hi"']);
    expect(parseArgs("a'b c'd")).toEqual(["ab cd"]);
  });
  it("rejects unterminated quotes and a trailing backslash", () => {
    expect(parseArgs(`--a "b`)).toContain("closing");
    expect(parseArgs("--a 'b")).toContain("closing");
    expect(typeof parseArgs("a\\")).toBe("string");
    expect(typeof buildRequest({ folder: "/a", defines: [], args: `"x` })).toBe("string");
  });
  it("keeps quoted args in the request", () => {
    expect(buildRequest({ folder: "/a", defines: [], args: `--name "a b"` })).toMatchObject({ args: ["--name", "a b"] });
  });
});

describe("helpers", () => {
  it("splits args", () => expect(splitArgs("")).toEqual([]));
  it("passes the host VNC password", () => {
    const status = toDisplayStatus({ available: true, width: 10, height: 5, vnc: { available: true }, password: "secret" });
    expect(status.vnc.password).toBe("secret");
  });
  it("maps the host display to a session status", () => {
    const status = toDisplayStatus({ available: true, width: 0, height: 0, vnc: { available: true } });
    expect(status).toMatchObject({ available: true, width: null, vnc: { available: true, password: null } });
  });
  it("treats starting and ready as active", () => {
    expect(isRunActive(null)).toBe(false);
    expect(isRunActive({ state: "ready" } as never)).toBe(true);
    expect(isRunActive({ state: "exited" } as never)).toBe(false);
  });
});

describe("availableActions", () => {
  const run = (state: string, actions: string[]) => ({ state, actions }) as never;
  it("offers reload and restart only to an active run that lists them", () => {
    expect(availableActions(run("ready", ["reload", "restart", "focus"]))).toEqual(["reload", "restart"]);
    expect(availableActions(run("ready", ["reload"]))).toEqual(["reload"]);
    expect(availableActions(run("ready", []))).toEqual([]);
    expect(availableActions(run("exited", ["reload", "restart"]))).toEqual([]);
    expect(availableActions(null)).toEqual([]);
  });
});

describe("log tail", () => {
  const line = (seq: number, text = `l${seq}`) => ({ seq, stream: "stdout" as const, text });
  it("appends only newer lines and keeps the last max", () => {
    expect(appendTail([], [line(1), line(2)], 5)).toEqual([line(1), line(2)]);
    expect(appendTail([line(1), line(2)], [line(2), line(3)], 5).map((l) => l.seq)).toEqual([1, 2, 3]);
    expect(appendTail([line(1), line(2), line(3)], [line(4), line(5)], 3).map((l) => l.seq)).toEqual([3, 4, 5]);
    const same = [line(1)];
    expect(appendTail(same, [line(1)], 5)).toBe(same);
  });
  it("joins lines for the clipboard", () => expect(logsText([line(1, "a"), line(2, "b")])).toBe("a\nb"));
});
