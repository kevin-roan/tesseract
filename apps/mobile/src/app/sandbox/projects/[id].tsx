import { useLocalSearchParams } from "expo-router";

import ProjectDetailView from "@/features/sandbox/components/project-detail-view";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ProjectScreen() {
  const params = useLocalSearchParams<{ id: string; process?: string }>();
  const projectId = firstParam(params.id) ?? "";
  return <ProjectDetailView key={projectId} projectId={projectId} processId={firstParam(params.process) ?? null} />;
}
