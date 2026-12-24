import { useLocalSearchParams } from "expo-router";

import Header from "@/components/ui/header";
import Screen from "@/components/ui/screen";
import FilePreviewView from "@/features/files/components/file-preview";
import { useFilePreview } from "@/features/files/hooks/use-file-preview";
import { firstParam } from "@/features/sandbox/utils/routes";

export default function FilePreviewScreen() {
  const params = useLocalSearchParams<{ id: string; path?: string }>();
  const screen = useFilePreview(firstParam(params.id) ?? "", firstParam(params.path) ?? "");

  return (
    <Screen scroll={false} header={<Header title={screen.title} subtitle={screen.subtitle} onBack={screen.back} />}>
      <FilePreviewView screen={screen} />
    </Screen>
  );
}
