import { useMemo } from "react";
import { useAgentProjects } from "../../agents/hooks/use-agent-runs";

export function useBrainProjects() {
  const { projects, names } = useAgentProjects();
  const confidential = useMemo(() => new Set(projects.filter((project) => project.confidential).map(({ id }) => id)), [projects]);
  return { projects, names, confidential };
}
