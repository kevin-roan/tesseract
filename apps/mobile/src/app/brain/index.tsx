import { useLocalSearchParams } from "expo-router";

import BrainView from "@/features/brain/components/brain-view";
import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function BrainScreen() {
  const params = useLocalSearchParams<{ on?: string }>();
  return (
    <SandboxScope id={firstParam(params.on)}>
      <BrainView />
    </SandboxScope>
  );
}
