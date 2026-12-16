import type { HostFolders } from "@tesseract/protocol";
import { projectIdFromName } from "@tesseract/protocol";

import type { ChoiceOption } from "../components/choice-tabs";

export const HOST_FOLDERS_COPY = {
  home: "Home",
  git: "Git",
  added: "Added",
  hint: "The agent works directly in the folder you open. Nothing is copied.",
  empty: "No folders here",
  failedTitle: "Can't read this folder",
  retry: "Retry",
  backHome: "Back to home",
  pick: "Choose a folder",
  open: (name: string) => `Open ${name}`,
  openExisting: (name: string) => `Go to ${name}`,
  folderLabel: (name: string, git: boolean, added: boolean) => [name, git ? "git repository" : null, added ? "already added" : null].filter(Boolean).join(", "),
} as const;

const FALLBACK_NAME = "project";

export const folderName = (path: string): string => path.split("/").filter(Boolean).at(-1) ?? path;

/** Project name for a folder; a folder without letters or digits still needs one. */
export const folderProjectName = (path: string): string => {
  const name = folderName(path);
  return projectIdFromName(name) ? name : FALLBACK_NAME;
};

/** From the home, through a projects root outside it, down to `path`; controllers without `root` only list the home. */
export function folderCrumbs({ path, home, root = home }: Pick<HostFolders, "path" | "home" | "root">): ChoiceOption[] {
  const outside = root !== home && !root.startsWith(`${home}/`);
  const base = outside ? root : home;
  const inner = path.startsWith(`${base}/`) ? path.slice(base.length + 1).split("/") : [];
  return [
    { id: home, label: HOST_FOLDERS_COPY.home },
    ...(outside ? [{ id: root, label: folderName(root) }] : []),
    ...inner.map((label, index) => ({ id: `${base}/${inner.slice(0, index + 1).join("/")}`, label })),
  ];
}

/** The home and the projects root hold projects; they are not projects themselves. */
export const isProjectFolder = ({ path, home, root }: Pick<HostFolders, "path" | "home" | "root">): boolean => path !== home && path !== root;
