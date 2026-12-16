import type { ProjectRuntime } from "@tesseract/protocol";
import { CubeIcon } from "phosphor-react-native";

import type { BadgeProps } from "@/components/ui/badge";

export const HOST_RUNTIME_COPY = {
  notice: (path: string) => `Agents, scripts and terminals work directly in ${path}.`,
  emptyProjects: "Projects show up on their own from your Claude Code chats on this computer. You can also open a folder.",
  openFolder: "Open folder",
} as const;

export const SANDBOX_RUNTIME_COPY = {
  badge: "Sandbox",
  emptyProjects: "Clone a repository or create a project in the sandbox.",
} as const;

export const projectsEmptyLabel = (onHost: boolean): string => (onHost ? HOST_RUNTIME_COPY : SANDBOX_RUNTIME_COPY).emptyProjects;

export const isHostRuntime = (runtime: ProjectRuntime | undefined): boolean => runtime === "host";

/** Direct access is the default, so only a sandbox is marked. */
export function runtimeBadge(runtime: ProjectRuntime | undefined): BadgeProps | undefined {
  return runtime === "sandbox" ? { label: SANDBOX_RUNTIME_COPY.badge, tone: "neutral", icon: CubeIcon } : undefined;
}
