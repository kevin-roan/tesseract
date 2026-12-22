import { useLocalSearchParams } from "expo-router";

import { useIslandRoute } from "@/features/island/hooks/use-island-route";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function IslandActionScreen() {
  const params = useLocalSearchParams<{ action: string; attach?: string; runId?: string }>();
  useIslandRoute(firstParam(params.action), { attach: firstParam(params.attach), runId: firstParam(params.runId) });
  return null;
}
