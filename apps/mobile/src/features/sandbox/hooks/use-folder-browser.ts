import { useCallback, useMemo, useState } from "react";

import { describeError } from "../utils/errors";
import { folderCrumbs, folderName, folderProjectName, HOST_FOLDERS_COPY, isProjectFolder } from "../utils/host-folders";
import { useCreateProject } from "./use-sandbox-mutations";
import { useSandboxNavigation } from "./use-sandbox-navigation";
import { useHostFolders, useProjects } from "./use-sandbox-queries";

/** Walks the computer's folders and opens one in place as a project. */
export function useFolderBrowser() {
  const { replaceWithProject } = useSandboxNavigation();
  const [path, setPath] = useState("");
  const folders = useHostFolders(path);
  const projects = useProjects();
  const create = useCreateProject();
  const { mutate, reset, isPending } = create;
  const data = folders.data;

  const open = useCallback(
    (next: string) => {
      reset();
      setPath(next);
    },
    [reset],
  );

  const linkedId = useMemo(() => projects.data?.find((project) => project.path === data?.path)?.id ?? null, [projects.data, data?.path]);
  const choosable = data !== undefined && isProjectFolder(data);

  const choose = useCallback(() => {
    if (!data || !choosable || isPending) return;
    if (linkedId) {
      replaceWithProject(linkedId);
      return;
    }
    mutate(
      { name: folderProjectName(data.path), path: data.path },
      { onSuccess: ({ project }) => replaceWithProject(project.id) },
    );
  }, [data, choosable, isPending, linkedId, mutate, replaceWithProject]);

  const name = data ? folderName(data.path) : "";

  return {
    path: data?.path ?? null,
    crumbs: data ? folderCrumbs(data) : [],
    entries: data?.entries ?? [],
    open,
    home: useCallback(() => open(""), [open]),
    loading: folders.isLoading,
    error: folders.error ? describeError(folders.error) : null,
    retry: () => void folders.refetch(),
    choosable,
    chooseLabel: !choosable ? HOST_FOLDERS_COPY.pick : linkedId ? HOST_FOLDERS_COPY.openExisting(name) : HOST_FOLDERS_COPY.open(name),
    choose,
    choosing: isPending,
    chooseError: create.error ? describeError(create.error) : null,
  };
}

export type FolderBrowserState = ReturnType<typeof useFolderBrowser>;
