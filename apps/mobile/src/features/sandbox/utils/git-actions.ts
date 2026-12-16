import { ArrowLineDownIcon, ArrowLineUpIcon, CheckIcon } from "phosphor-react-native";
import { PROJECT_GIT_ACTIONS, type ProjectGitAction } from "@tesseract/protocol";

import type { OptionMenuItem } from "../components/option-menu";

export const GIT_COPY = {
  title: "Git",
  menuTitle: "Git",
  actions: "Git actions",
  commitTitle: "Commit all changes",
  commitLabel: "Commit message",
  commitSave: "Commit",
  done: { pull: "Pulled.", push: "Pushed.", commit: "Committed." } satisfies Record<ProjectGitAction, string>,
} as const;

export const GIT_ACTION_OPTIONS: OptionMenuItem[] = [
  { id: "pull", label: "Pull", description: "git pull --ff-only", icon: ArrowLineDownIcon },
  { id: "push", label: "Push", description: "git push", icon: ArrowLineUpIcon },
  { id: "commit", label: "Commit all…", description: "Stage every change and commit it", icon: CheckIcon },
];

export const isGitAction = (id: string): id is ProjectGitAction => (PROJECT_GIT_ACTIONS as readonly string[]).includes(id);
