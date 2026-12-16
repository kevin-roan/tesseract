import { ChatsCircleIcon, CubeIcon, DesktopIcon, TerminalIcon, type Icon } from "phosphor-react-native";

export type AppTabName = "index" | "projects" | "terminals" | "machine";

export type AppTab = { name: AppTabName; label: string; icon: Icon };

export const APP_TABS: readonly AppTab[] = [
  { name: "index", label: "Chats", icon: ChatsCircleIcon },
  { name: "projects", label: "Projects", icon: CubeIcon },
  { name: "terminals", label: "Terminals", icon: TerminalIcon },
  { name: "machine", label: "Machine", icon: DesktopIcon },
];

export const TAB_ROUTES = { chats: "/", projects: "/projects", terminals: "/terminals", machine: "/machine" } as const;
