import { useLocalSearchParams } from "expo-router";

import BrainContextView from "@/features/brain/components/brain-context-view";
import { usePinnedSandbox } from "@/features/brain/hooks/use-pinned-sandbox";
import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function BrainContextScreen() {
  const params = useLocalSearchParams<{ id: string; on?: string }>();
  const id = firstParam(params.id) ?? "";
  const sandboxId = usePinnedSandbox(firstParam(params.on));
  return (
    <SandboxScope id={sandboxId}>
      <BrainContextView key={id} contextId={id} />
    </SandboxScope>
  );
}
