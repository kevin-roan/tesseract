import { sampleAgentRun, sampleBuild, sampleProcess, sampleProject, sampleUsageReport } from "@tesseract/protocol/fixtures";
import { THEMES } from "@tesseract/protocol/themes";
import type { AgentRun, ClaudeLimits } from "@tesseract/protocol";

import type { MetricSample } from "@/features/sandbox/utils/metrics";
import { chatLink } from "@/features/widgets/utils/links";
import { widgetPalette, widgetPalettes } from "@/features/widgets/utils/palette";
import { widgetChats, widgetGauges, widgetHistory, widgetLimits, widgetSignature, widgetSnapshot, widgetTasks } from "@/features/widgets/utils/snapshot";

const GIB = 1024 ** 3;
const pendingQuestion = { id: "q", questions: [{ question: "Ship it?", header: "", multiSelect: false, options: [{ label: "Yes", description: "" }] }] };
const run = (overrides: Partial<AgentRun>): AgentRun => ({ ...sampleAgentRun, ...overrides });
const window = (utilization: number) => ({ utilization, resetsAt: "2026-09-23T12:00:00.000Z" });
const account = (accountId: string, session: number | null) => ({
  accountId,
  session: session === null ? null : window(session),
  weekly: null,
  weeklyOpus: null,
  weeklySonnet: null,
  error: null,
});
const limits = (...accounts: ClaudeLimits["accounts"]): ClaudeLimits => ({ fetchedAt: "2026-09-23T10:00:00.000Z", accounts });
const sample = (overrides: Partial<MetricSample> = {}): MetricSample => ({
  t: 0, cores: 4, load1: 2, load5: 0, load15: 0, memUsed: 4 * GIB, memTotal: 16 * GIB, diskUsed: 512 * GIB, diskTotal: 1024 * GIB, ...overrides,
});
const palettes = widgetPalettes({ appearance: "system", darkTheme: "graphite", lightTheme: "one-light" });

describe("widgetPalettes", () => {
  it("gives the native side opaque hex colors for every theme", () => {
    for (const theme of THEMES) {
      for (const color of Object.values(widgetPalette(theme.id))) expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("follows the device's mode only when the app does", () => {
    expect(palettes.light).not.toEqual(palettes.dark);
    const dark = widgetPalettes({ appearance: "dark", darkTheme: "graphite", lightTheme: "one-light" });
    expect(dark.light).toEqual(dark.dark);
    expect(dark.dark).toEqual(widgetPalette("graphite"));
  });
});

describe("widgetTasks", () => {
  it("puts the run that waits first, then builds with their progress and processes", () => {
    const tasks = widgetTasks({
      runs: [run({ id: "run_new", startedAt: "2026-09-23T11:00:00.000Z" }), run({ id: "run_wait", pendingQuestion }), run({ id: "run_done", state: "succeeded" })],
      builds: [{ ...sampleBuild, state: "running", stage: "bundling", progress: 0.456 }],
      processes: [sampleProcess, { ...sampleProcess, id: "prc_done", state: "exited" }],
      projects: [sampleProject],
    });
    expect(tasks.map((task) => task.id)).toEqual(["run_wait", "run_new", sampleBuild.id, sampleProcess.id]);
    expect(tasks[0]).toMatchObject({ waiting: true, detail: "Ship it?", link: "tesseract://island/run/run_wait" });
    expect(tasks[2]).toMatchObject({ progress: 0.46, detail: "Bundling" });
  });
});

describe("widgetChats", () => {
  it("marks a chat whose run asks something, with or without an inbox item", () => {
    const [chat] = widgetChats({ runs: [run({ pendingQuestion })] });
    expect(chat.state).toBe("attention");
  });

  it("links every kind of chat", () => {
    expect(chatLink({ kind: "agentRun", id: "run_1" })).toBe("tesseract://island/run/run_1");
    expect(chatLink({ kind: "terminal", id: "trm_1" })).toBe("tesseract://sandbox/terminal/trm_1");
    expect(chatLink({ kind: "resume", id: "a/b" })).toBe("tesseract://chats/a%2Fb");
  });
});

describe("widgetLimits", () => {
  it("shows the account closest to a limit", () => {
    expect(widgetLimits(limits(account("claude", 20), account("work", 95), account("none", null)))).toEqual([
      { id: "session", label: "Session", ratio: 0.95, tone: "danger", resetsAt: "2026-09-23T12:00:00.000Z" },
    ]);
  });

  it("is empty without a subscription", () => {
    expect(widgetLimits(undefined)).toEqual([]);
    expect(widgetLimits(limits(account("none", null)))).toEqual([]);
  });
});

describe("performance", () => {
  it("reads the gauges and caps an overloaded CPU", () => {
    expect(widgetGauges(sample({ load1: 9 }))).toEqual([
      { id: "cpu", label: "CPU", ratio: 1, detail: "4 cores" },
      { id: "memory", label: "Memory", ratio: 0.25, detail: "4 / 16 GB" },
      { id: "disk", label: "Disk", ratio: 0.5, detail: "512 GB / 1 TB" },
    ]);
    expect(widgetGauges(undefined)).toEqual([]);
  });

  it("averages a long history into the asked number of points", () => {
    const history = widgetHistory(Array.from({ length: 100 }, (_, t) => sample({ t, load1: t < 50 ? 0 : 4 })), 4);
    expect(history).toEqual([0, 0, 1, 1]);
    expect(widgetHistory([sample()], 4)).toEqual([0.5]);
  });
});

describe("widgetSnapshot", () => {
  it("counts tasks past the listed ones and ignores the time in its signature", () => {
    const sources = {
      machine: "Test box",
      palettes,
      runs: Array.from({ length: 9 }, (_, index) => run({ id: `run_${index}` })),
      usage: sampleUsageReport,
    };
    const snapshot = widgetSnapshot({ ...sources, now: 1 });
    expect(snapshot.tasks).toHaveLength(6);
    expect(snapshot.taskCount).toBe(9);
    expect(snapshot.usage).toMatchObject({ tokensToday: "68.4k", sessionsToday: 2, messagesToday: 12 });
    expect(widgetSignature(snapshot)).toBe(widgetSignature(widgetSnapshot({ ...sources, now: 2 })));
  });
});
