import { useCallback, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Project } from "@tesseract/protocol";

import { selectWorkspaceIds, useHostStore } from "@/features/host-shell/store/host-store";
import { getSandboxClient } from "@/features/sandbox/api/client";
import { sandboxKeys } from "@/features/sandbox/api/query-keys";
import { useProjects } from "@/features/sandbox/hooks/use-sandbox-queries";
import { useSandboxStore } from "@/features/sandbox/store/sandbox-store";

import { projectModeKey, useProjectModesStore } from "../store/project-modes";
import { mergedProjects, projectSide, type ProjectSides } from "../utils/project-sides";
import { otherMode, runtimePair, runtimeTarget, type RuntimeMode } from "../utils/runtime-mode";

const NO_PROJECTS: Project[] = [];

/**
 * The sandbox and host sides of the active computer, per project: which sides have it, where it runs (remembered per
 * project), and switching it. Without a linked sandbox there is one side and everything stays on the active machine.
 */
export function useMachineSides() {
  const activeId = useSandboxStore((state) => state.activeId);
  const sandboxes = useSandboxStore((state) => state.sandboxes);
  const tokens = useSandboxStore((state) => state.tokens);
  const setActive = useSandboxStore((state) => state.setActive);
  const workspaces = useHostStore(selectWorkspaceIds);
  const modes = useProjectModesStore((state) => state.modes);
  const setMode = useProjectModesStore((state) => state.setMode);
  const activeProjects = useProjects().data ?? NO_PROJECTS;

  const pair = useMemo(() => runtimePair(activeId, workspaces, sandboxes.map(({ id }) => id)), [activeId, workspaces, sandboxes]);
  const otherId = pair ? runtimeTarget(pair, otherMode(pair.mode)) : null;
  const other = otherId ? (sandboxes.find(({ id }) => id === otherId) ?? null) : null;
  const token = other ? (tokens[other.id] ?? null) : null;
  const client = useMemo(() => (other && token ? getSandboxClient(other, token) : null), [other, token]);

  const otherQuery = useQuery({
    queryKey: other ? sandboxKeys.projects(other.id) : sandboxKeys.root,
    queryFn: ({ signal }) => {
      if (!client) throw new Error("No computer is added.");
      return client.listProjects({ signal });
    },
    enabled: client !== null,
  });
  const otherProjects = pair ? (otherQuery.data ?? NO_PROJECTS) : NO_PROJECTS;

  const sidesOf = useCallback(
    (projectId: string): ProjectSides => {
      const onActive = activeProjects.some(({ id }) => id === projectId);
      const onOther = otherProjects.some(({ id }) => id === projectId);
      if (!pair) return { sandbox: onActive, host: onActive };
      return pair.mode === "sandbox" ? { sandbox: onActive, host: onOther } : { sandbox: onOther, host: onActive };
    },
    [activeProjects, otherProjects, pair],
  );

  const sideOf = useCallback(
    (projectId: string): RuntimeMode => {
      if (!pair) return "host";
      return projectSide(modes[projectModeKey(pair.sandboxId, projectId)], pair.mode, sidesOf(projectId));
    },
    [pair, modes, sidesOf],
  );

  const projects = useMemo(
    () => (pair ? mergedProjects(activeProjects, otherProjects, sideOf, pair.mode) : activeProjects),
    [pair, activeProjects, otherProjects, sideOf],
  );

  const switchProject = useCallback(
    (projectId: string, mode: RuntimeMode) => {
      if (!pair) return;
      setMode(projectModeKey(pair.sandboxId, projectId), mode);
      if (mode !== pair.mode) setActive(runtimeTarget(pair, mode));
    },
    [pair, setMode, setActive],
  );

  /** Makes the project's side the active machine before it opens. */
  const prepare = useCallback(
    (projectId: string) => {
      if (pair) switchProject(projectId, sideOf(projectId));
    },
    [pair, sideOf, switchProject],
  );

  return { paired: pair !== null, mode: pair?.mode ?? null, projects, sidesOf, prepare, switchProject };
}
