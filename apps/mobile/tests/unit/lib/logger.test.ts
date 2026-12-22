import { __reset, files } from "../../mocks/expo-file-system";

import { writeLogReport } from "@/features/settings/services/device-logs";
import { logFileName, logReportHeader } from "@/features/settings/utils/logs";
import { clearLogEntries, createLogger, formatEntry, logEntries } from "@/lib/logger";
import { flushLogs, initLogStorage, previousSessionLog } from "@/lib/logger/storage";

const info = {
  version: "1.2.3",
  build: "7",
  channel: "preview",
  runtimeVersion: "abc",
  updateId: null,
  createdAt: null,
  isEmbeddedLaunch: true,
  platform: "android 35",
  isDev: false,
};

beforeEach(() => {
  __reset();
  clearLogEntries();
});

describe("logger", () => {
  it("records entries with their scope and data", () => {
    const log = createLogger("tailnet");
    log.warn("forward failed", { target: "studio:7700", error: new Error("refused") });

    const [entry] = logEntries();
    expect(entry).toMatchObject({ level: "warn", scope: "tailnet", message: "forward failed" });
    expect(formatEntry(entry)).toMatch(/WARN  \[tailnet\] forward failed \{"target":"studio:7700","error":"Error: refused"\}$/);
  });

  it("keeps the previous session on disk and writes a report with both", () => {
    files["file:///document/logs/session.log"] = { base64: "old line\n", size: 9 };
    initLogStorage();
    createLogger("events").info("hello");
    flushLogs();

    expect(previousSessionLog()).toBe("old line\n");
    expect(files["file:///document/logs/session.log"]?.base64).toContain("[events] hello");

    const now = new Date("2026-12-21T10:20:30.000Z");
    const name = logFileName(info.platform, now);
    const header = logReportHeader(info, { computer: "studio", link: "connecting", tailnet: null, now });
    const report = writeLogReport(name, header);

    expect(name).toBe("tesseract-android-2026-12-21-10-20-30.log");
    const text = files[report.uri]?.base64 ?? "";
    expect(text).toContain("Computer: studio · link connecting");
    expect(text).toContain("== Previous session ==\nold line");
    expect(text).toContain("[events] hello");
  });
});
