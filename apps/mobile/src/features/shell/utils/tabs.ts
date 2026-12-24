import { ChatsCircleIcon, CubeIcon, DesktopIcon, KanbanIcon, type Icon } from "phosphor-react-native";

export type AppTabName = "index" | "projects" | "issues" | "machine";

export type AppTab = { name: AppTabName; label: string; icon: Icon };

export const APP_TABS: readonly AppTab[] = [
  { name: "index", label: "Chats", icon: ChatsCircleIcon },
  { name: "projects", label: "Projects", icon: CubeIcon },
  { name: "issues", label: "Issues", icon: KanbanIcon },
  { name: "machine", label: "Machine", icon: DesktopIcon },
];

export const TAB_ROUTES = { chats: "/", projects: "/projects", issues: "/issues", machine: "/machine" } as const;
