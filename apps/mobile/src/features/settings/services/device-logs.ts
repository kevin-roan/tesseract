import { Directory, File, Paths } from "expo-file-system";

import { taildropSend } from "@/features/tailnet";
import { formatEntry, logEntries } from "@/lib/logger";
import { flushLogs, previousSessionLog } from "@/lib/logger/storage";

const OUTBOX_DIR = "device-logs";

export type LogReport = { name: string; uri: string };

function reportText(header: string[]): string {
  const previous = previousSessionLog().trimEnd();
  const current = logEntries().map(formatEntry).join("\n");
  return [
    ...header,
    "",
    "== Previous session ==",
    previous || "(none)",
    "",
    "== This session ==",
    current || "(empty)",
    "",
  ].join("\n");
}

/** Writes this session's log, and the one before the last launch, to a file in the cache. */
export function writeLogReport(name: string, header: string[]): LogReport {
  flushLogs();
  const folder = new Directory(Paths.cache, OUTBOX_DIR);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true, idempotent: true });
  const file = new File(folder, name);
  file.write(reportText(header));
  return { name, uri: file.uri };
}

/** Sends the log to a tailnet peer with Taildrop; on a Tesseract computer it lands in Downloads/Tesseract. */
export async function sendLogReport(peerId: string, name: string, header: string[]): Promise<string> {
  const report = writeLogReport(name, header);
  await taildropSend(peerId, report.uri, report.name);
  return report.name;
}
