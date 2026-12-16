import { useLocalSearchParams } from "expo-router";

import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import ProjectFilesList from "@/features/files/components/project-files-list";
import { useProjectFilesScreen } from "@/features/files/hooks/use-project-files-screen";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function ProjectFilesScreen() {
  const params = useLocalSearchParams<{ id: string; path?: string }>();
  const screen = useProjectFilesScreen(firstParam(params.id) ?? "", firstParam(params.path) ?? "");

  return (
    <Screen
      refreshing={screen.refreshing}
      onRefresh={screen.refresh}
      header={<Header title={screen.title} subtitle={screen.subtitle} onBack={screen.back} />}
    >
      <ProjectFilesList screen={screen} />
    </Screen>
  );
}
