import type { AgentKind } from "@tesseract/protocol";
import type { AgentDriver } from "../types";
import { antigravityDriver } from "./antigravity";
import { claudeDriver } from "./claude";
import { codexDriver } from "./codex";
import { cursorDriver } from "./cursor";
import { opencodeDriver } from "./opencode";

export const AGENT_DRIVERS: Record<AgentKind, AgentDriver> = {
  claude: claudeDriver,
  codex: codexDriver,
  opencode: opencodeDriver,
  antigravity: antigravityDriver,
  cursor: cursorDriver,
};
