import { useMemo, useState } from "react";

import { projectTabs, type ProjectTab } from "../utils/project-tabs";

export function useProjectTab(onHost: boolean, initial: ProjectTab) {
  const [selected, select] = useState<ProjectTab>(initial);
  const options = useMemo(() => projectTabs(onHost), [onHost]);
  const tab = options.some(({ value }) => value === selected) ? selected : "overview";
  return { tab, select, options };
}
