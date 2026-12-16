import { useLocalSearchParams } from "expo-router";

import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import DiffView from "@/features/diff/components/diff-view";
import { useDiffScreen } from "@/features/diff/hooks/use-diff-screen";
import { SandboxScope } from "@/features/sandbox/hooks/sandbox-scope";
import { firstParam } from "@/features/sandbox/utils/routes";

function DiffScreen({ projectId }: { projectId: string }) {
  const screen = useDiffScreen(projectId);

  return (
    <Screen scroll={false} header={<Header title={screen.title} subtitle={screen.subtitle} onBack={screen.back} />}>
      <DiffView
        rows={screen.rows}
        loading={screen.loading}
        error={screen.error}
        empty={screen.empty}
        truncated={screen.truncated}
        refreshing={screen.refreshing}
        onRefresh={screen.refresh}
        onToggle={screen.toggle}
      />
    </Screen>
  );
}

export default function ProjectDiffRoute() {
  const params = useLocalSearchParams<{ id: string; on?: string }>();

  return (
    <SandboxScope id={firstParam(params.on)}>
      <DiffScreen projectId={firstParam(params.id) ?? ""} />
    </SandboxScope>
  );
}
