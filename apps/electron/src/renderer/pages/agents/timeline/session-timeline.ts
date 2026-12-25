import type { SessionMessage } from "@tesseract/protocol";
import { TOOL_SEPARATOR } from "./constants";
import { timelineItem, type TimelineItem } from "./model";

function toolStep(key: string, summary: string): TimelineItem {
  const at = summary.indexOf(TOOL_SEPARATOR);
  return at === -1
    ? timelineItem(key, "tool", { tool: summary })
    : timelineItem(key, "tool", { tool: summary.slice(0, at), text: summary.slice(at + TOOL_SEPARATOR.length) });
}

/** A session's messages as a run's timeline shows them: tool calls between two replies fold into one activity. */
export function buildSessionTimeline(messages: readonly SessionMessage[]): TimelineItem[] {
  const items: TimelineItem[] = [];
  let since: string | null = null;
  const settle = (at: string) => {
    const last = items.at(-1);
    if (last?.kind === "activity") items[items.length - 1] = { ...last, endedAt: at };
  };
  for (const { id, role, text, tools, at } of messages) {
    if (role === "user") {
      items.push(timelineItem(id, "prompt", { text, startedAt: at }));
      since = at;
      continue;
    }
    if (text) {
      settle(at);
      items.push(timelineItem(id, "text", { text }));
      since = at;
    }
    if (tools.length === 0) continue;
    const steps = tools.map((tool, index) => toolStep(`${id}:${index}`, tool));
    const last = items.at(-1);
    if (last?.kind === "activity") items[items.length - 1] = { ...last, steps: [...last.steps, ...steps], endedAt: at };
    else items.push(timelineItem(`${id}:tools`, "activity", { steps, startedAt: since ?? at, endedAt: at }));
  }
  return items;
}
