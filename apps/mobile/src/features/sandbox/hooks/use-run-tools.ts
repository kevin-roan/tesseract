import { useMemo, useState } from "react";
import { ArrowsLeftRightIcon, CubeIcon, DotsThreeIcon, FolderOpenIcon, GitForkIcon, SparkleIcon, TerminalIcon, TerminalWindowIcon } from "phosphor-react-native";

import type { HeaderAction } from "@/components/ui/header";
import type { MenuItem } from "@/components/ui/menu";
import { HANDOFF_COPY, RUN_TOOLS_COPY } from "@/features/chat/utils/content";

import { useSandboxNavigation } from "./use-sandbox-navigation";

type RunToolsOptions = {
  projectId: string | null;
  sessionId: string | null;
  running: boolean;
  /** Set while the chat can be forked. */
  onFork?: () => void;
  /** Set while another provider can continue a copy of the chat. */
  onHandoff?: () => void;
};

export function useRunTools({ projectId, sessionId, running, onFork, onHandoff }: RunToolsOptions) {
  const nav = useSandboxNavigation();
  const [visible, setVisible] = useState(false);

  const items = useMemo<MenuItem[]>(() => {
    const project = projectId ?? undefined;
    const list: MenuItem[] = [
      {
        id: "shell",
        label: RUN_TOOLS_COPY.shell,
        detail: RUN_TOOLS_COPY.shellDetail,
        icon: TerminalIcon,
        onPress: () => nav.newTerminal({ kind: "shell", projectId: project }),
      },
    ];
    if (sessionId)
      list.push({
        id: "claude-cli",
        label: RUN_TOOLS_COPY.claudeCli,
        detail: running ? RUN_TOOLS_COPY.claudeCliFork : RUN_TOOLS_COPY.claudeCliResume,
        icon: SparkleIcon,
        onPress: () => nav.newTerminal({ kind: "claude", projectId: project, resumeSessionId: sessionId, forkSession: running }),
      });
    if (onFork) list.push({ id: "fork", label: RUN_TOOLS_COPY.fork, detail: RUN_TOOLS_COPY.forkDetail, icon: GitForkIcon, onPress: onFork });
    if (onHandoff) list.push({ id: "handoff", label: HANDOFF_COPY.action, detail: HANDOFF_COPY.actionDetail, icon: ArrowsLeftRightIcon, onPress: onHandoff });
    list.push(
      projectId
        ? { id: "files", label: RUN_TOOLS_COPY.files, detail: RUN_TOOLS_COPY.filesDetail, icon: FolderOpenIcon, onPress: () => nav.projectFiles(projectId) }
        : { id: "files", label: RUN_TOOLS_COPY.files, detail: RUN_TOOLS_COPY.allFiles, icon: FolderOpenIcon, onPress: () => nav.files() },
      { id: "terminals", label: RUN_TOOLS_COPY.terminals, detail: RUN_TOOLS_COPY.terminalsDetail, icon: TerminalWindowIcon, onPress: nav.terminals },
    );
    if (projectId)
      list.push({ id: "project", label: RUN_TOOLS_COPY.project, detail: RUN_TOOLS_COPY.projectDetail, icon: CubeIcon, onPress: () => nav.project(projectId) });
    return list;
  }, [nav, projectId, sessionId, running, onFork, onHandoff]);

  const action = useMemo<HeaderAction>(
    () => ({ id: "more", icon: DotsThreeIcon, label: RUN_TOOLS_COPY.more, onPress: () => setVisible(true) }),
    [],
  );

  return {
    action,
    menu: { visible, items, title: RUN_TOOLS_COPY.title, onClose: () => setVisible(false) },
  };
}
