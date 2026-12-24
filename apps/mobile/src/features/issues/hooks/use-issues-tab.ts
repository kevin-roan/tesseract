import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxProblems } from "@/features/sandbox/hooks/use-sandbox-problems";

import { useProjectIssuesScreen } from "./use-project-issues-screen";

export function useIssuesTab() {
  const screen = useProjectIssuesScreen("");
  const problems = useSandboxProblems(null);
  const { pair } = useSandboxNavigation();
  return { screen, problems, pair };
}
