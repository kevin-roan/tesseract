import { useLocalSearchParams } from "expo-router";

import NewBrainContextView from "@/features/brain/components/new-brain-context-view";
import { usePinnedSandbox } from "@/features/brain/hooks/use-pinned-sandbox";
import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function NewBrainContextScreen() {
  const params = useLocalSearchParams<{ on?: string }>();
  const sandboxId = usePinnedSandbox(firstParam(params.on));
  return (
    <SandboxScope id={sandboxId}>
      <NewBrainContextView />
    </SandboxScope>
  );
}
