import type { HostAppRun } from "@tesseract/protocol";

import { hostDisplayPageUrl } from "@/features/host-shell/utils/display";
import {
  appendRunLogs,
  buildRunRequest,
  EMPTY_RUN_LOGS,
  isRunLive,
  newDefineRow,
  RUN_COPY,
  runStateLabel,
  runStateTone,
} from "@/features/host-shell/utils/run";

const row = (id: number, key: string, value: string) => ({ id, key, value });
const form = (overrides: Partial<Parameters<typeof buildRunRequest>[0]> = {}) => ({
  folder: "/home/dev/app",
  defines: [newDefineRow(0)],
  args: "",
  ...overrides,
});
const run = (state: HostAppRun["state"]) => ({ state }) as HostAppRun;

describe("buildRunRequest", () => {
  it("sends only the folder when nothing else is filled", () => {
    expect(buildRunRequest(form())).toEqual({ ok: true, request: { target: "flutter-linux", cwd: "/home/dev/app" } });
  });

  it("drops blank rows and keeps the filled defines and parsed args", () => {
    const result = buildRunRequest(
      form({ defines: [row(0, "API_BASE_URL", "http://localhost:8000/api/v1"), row(1, "", ""), row(2, " MODE ", "dev")], args: `--flavor "my app"` }),
    );
    expect(result).toEqual({
      ok: true,
      request: {
        target: "flutter-linux",
        cwd: "/home/dev/app",
        dartDefines: { API_BASE_URL: "http://localhost:8000/api/v1", MODE: "dev" },
        args: ["--flavor", "my app"],
      },
    });
  });

  it("never sends the placeholder values", () => {
    const result = buildRunRequest(form());
    expect(JSON.stringify(result)).not.toContain(RUN_COPY.valuePlaceholder);
  });

  it("rejects a missing or relative folder", () => {
    expect(buildRunRequest(form({ folder: "  " }))).toEqual({ ok: false, error: RUN_COPY.noFolder });
    expect(buildRunRequest(form({ folder: "app" }))).toEqual({ ok: false, error: RUN_COPY.badFolder });
  });

  it("rejects invalid, nameless and duplicate defines", () => {
    expect(buildRunRequest(form({ defines: [row(0, "1BAD", "x")] }))).toMatchObject({ ok: false });
    expect(buildRunRequest(form({ defines: [row(0, "", "x")] }))).toMatchObject({ ok: false });
    expect(buildRunRequest(form({ defines: [row(0, "A", "1"), row(1, "A", "2")] }))).toEqual({ ok: false, error: "A is defined twice." });
    expect(buildRunRequest(form({ defines: [row(0, "A", "a\nb")] }))).toMatchObject({ ok: false });
  });

  it("rejects too many defines", () => {
    const many = Array.from({ length: 33 }, (_, index) => row(index, `K${index}`, "v"));
    expect(buildRunRequest(form({ defines: many }))).toEqual({ ok: false, error: RUN_COPY.tooMany });
  });

  it("reports an unterminated quote in the arguments", () => {
    expect(buildRunRequest(form({ args: `--name "oops` }))).toMatchObject({ ok: false });
  });
});

describe("run state", () => {
  it("labels and tones the states", () => {
    expect(runStateLabel(null)).toBe("Idle");
    expect(runStateLabel(run("ready"))).toBe("Running");
    expect(runStateTone(run("failed"))).toBe("danger");
    expect(runStateTone(run("starting"))).toBe("warning");
    expect(isRunLive(run("starting"))).toBe(true);
    expect(isRunLive(run("stopped"))).toBe(false);
    expect(isRunLive(null)).toBe(false);
  });
});

describe("appendRunLogs", () => {
  const line = (seq: number, text: string) => ({ seq, stream: "stdout" as const, text });

  it("appends new lines once and advances the cursor", () => {
    const first = appendRunLogs(EMPTY_RUN_LOGS, { lines: [line(0, "a"), line(1, "b")], next: 2 });
    const second = appendRunLogs(first, { lines: [line(1, "b"), line(2, "c")], next: 3 });
    expect(second).toEqual({ lines: ["a", "b", "c"], next: 3 });
  });

  it("keeps only the last lines", () => {
    const lines = Array.from({ length: 5 }, (_, index) => line(index, `l${index}`));
    expect(appendRunLogs(EMPTY_RUN_LOGS, { lines, next: 5 }, 2).lines).toEqual(["l3", "l4"]);
  });
});

describe("hostDisplayPageUrl", () => {
  const client = (display: object) =>
    ({
      hostDisplay: async () => display,
      createTicket: async () => ({ ticket: "t1" }),
      httpUrl: (path: string) => `https://host.test${path}`,
    }) as never;

  it("builds the noVNC page url with the ticket and password", async () => {
    const url = await hostDisplayPageUrl(client({ available: true, vnc: { available: true }, password: "pw" }));
    expect(url).toContain("https://host.test/ui/vnc#");
    expect(url).toContain("ticket=t1");
    expect(url).toContain("password=pw");
  });

  it("explains why the display is unavailable", async () => {
    await expect(hostDisplayPageUrl(client({ available: false, vnc: { available: false }, reason: "Install Xvnc" }))).rejects.toThrow("Install Xvnc");
  });
});
