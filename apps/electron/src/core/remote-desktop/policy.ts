import type { DesktopPolicy } from "@tesseract/protocol";

export type Verdict = "allow" | "ask" | "deny";

export function viewVerdict(policy: DesktopPolicy): Verdict {
  if (policy === "off") return "deny";
  return policy === "ask" ? "ask" : "allow";
}

export function controlVerdict(policy: DesktopPolicy, inputAvailable: boolean): Verdict {
  if (policy === "off" || !inputAvailable) return "deny";
  return policy === "control" ? "allow" : "ask";
}
