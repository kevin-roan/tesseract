import type { PageId } from "../../shared/routes";
import { DEEP_LINK_FLAG_VALUES } from "../constants";

type PageParams = Record<string, string | boolean>;
type ParamKind = "text" | "flag";

const PAGE_PARAMS: Record<PageId, Record<string, ParamKind>> = {
  overview: {},
  inbox: {},
  agents: { new: "flag", search: "flag", runId: "text", prompt: "text", filter: "text" },
  chats: {},
  verdicts: { verdictId: "text", create: "flag" },
  brain: { contextId: "text", create: "flag" },
  projects: { projectId: "text", tab: "text", create: "flag" },
  issues: { issueId: "text", projectId: "text", create: "flag" },
  files: { view: "text" },
  terminals: { terminalId: "text" },
  display: {},
  processes: {},
  containers: { create: "flag" },
  domains: {},
  shell: { terminalId: "text" },
  emulator: {},
  "host-run": {},
};

function flag(value: string): boolean {
  return DEEP_LINK_FLAG_VALUES.includes(value.trim().toLowerCase());
}

export function deepLinkParams(page: PageId, search: URLSearchParams): PageParams {
  const allowed = PAGE_PARAMS[page];
  const params: PageParams = {};
  for (const [key, kind] of Object.entries(allowed)) {
    const value = search.get(key);
    if (value === null) continue;
    if (kind === "flag") {
      if (flag(value)) params[key] = true;
    } else if (value.trim()) {
      params[key] = value;
    }
  }
  return params;
}
