import type { AgentKind } from "@tesseract/protocol";
import type { ReactNode } from "react";
import { ANTIGRAVITY_LOGO_PATH, CLAUDE_LOGO_PATH, CODEX_LOGO_PATH, CURSOR_CUBE_PATH, CURSOR_POINTER_PATH, OPENCODE_FILL, OPENCODE_FRAME_PATH } from "./constants";

export const AGENT_MARKS: Readonly<Record<AgentKind, ReactNode>> = {
  claude: <path d={CLAUDE_LOGO_PATH} fill="currentColor" />,
  codex: <path d={CODEX_LOGO_PATH} fill="currentColor" fillRule="evenodd" />,
  opencode: (
    <>
      <rect {...OPENCODE_FILL} fill="currentColor" opacity={0.45} />
      <path d={OPENCODE_FRAME_PATH} fill="currentColor" fillRule="evenodd" />
    </>
  ),
  antigravity: <path d={ANTIGRAVITY_LOGO_PATH} fill="currentColor" />,
  cursor: (
    <>
      <path d={CURSOR_CUBE_PATH} fill="currentColor" opacity={0.4} />
      <path d={CURSOR_POINTER_PATH} fill="currentColor" />
    </>
  ),
};
