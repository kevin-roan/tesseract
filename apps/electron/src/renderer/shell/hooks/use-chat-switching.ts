import { useMemo } from "react";
import { CHAT_JUMPS } from "../../app/shortcuts/constants";
import { useKeyCommands, type KeyCommandHandlers } from "../../app/shortcuts/command-bus";
import { useRangedRuns } from "../../features/agents/hooks/use-chat-range";
import { useAgentsUi } from "../../features/agents/store";
import { useWorkspaceRuns } from "../../features/projects/hooks/use-workspace";
import { cycle, type CycleStep } from "../../lib/cycle";
import { chatRunId, sidebarRecentChats } from "../sidebar-model";

/** Next, previous and numbered chat, in the order of the sidebar's Chats list (shown or not). */
export function useChatSwitching(open: (runId: string) => void, enabled = true): void {
  const runs = useWorkspaceRuns();
  const listed = useRangedRuns(runs);
  const ids = useMemo(() => sidebarRecentChats(listed, 0).map((chat) => chat.id), [listed]);
  const step = (by: CycleStep) => () => {
    const selected = useAgentsUi.getState().selectedRunId;
    const next = cycle(ids, selected && chatRunId(runs, selected), by);
    if (next) open(next);
  };
  const jump = (position: number) => () => {
    const id = ids[position - 1];
    if (id) open(id);
  };
  const jumps: KeyCommandHandlers = Object.fromEntries(CHAT_JUMPS.map((position) => [`chatJump${position}`, jump(position)]));
  useKeyCommands({ chatNext: step(1), chatPrevious: step(-1), ...jumps }, enabled);
}
