import { useLocalSearchParams } from "expo-router";

import ProjectAnalyticsView from "@/features/analytics/components/project-analytics-view";

export default function ProjectAnalyticsScreen() {
  const { id, days } = useLocalSearchParams<{ id: string; days?: string }>();
  return <ProjectAnalyticsView id={String(id ?? "")} days={days} />;
}
