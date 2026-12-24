import { router } from "expo-router";

import { useProjectFileContent } from "@/features/sandbox/hooks/use-sandbox-queries";

import { describeFileError } from "../utils/errors";

export function useFilePreview(projectId: string, path: string) {
  const content = useProjectFileContent(projectId, path);

  return {
    title: path.slice(path.lastIndexOf("/") + 1),
    subtitle: path,
    back: () => {
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: "/sandbox/files/[id]", params: { id: projectId } });
    },
    preview: content.data,
    loading: content.isLoading,
    error: content.error ? describeFileError(content.error) : null,
    retry: () => void content.refetch(),
  };
}
