import { useCallback, useMemo } from "react";
import { router, type Href } from "expo-router";
import { MagnifyingGlassIcon, PlusIcon, TrayIcon, XIcon } from "phosphor-react-native";
import type { AgentRun } from "@tesseract/protocol";

import type { HeaderAction } from "@/components/ui/header";
import { useChatComposer } from "@/features/chat/hooks/use-chat-composer";
import { useProjectOptions } from "@/features/chat/hooks/use-project-options";
import { useInbox } from "@/features/inbox/hooks/use-inbox";
import { INBOX_ROUTE } from "@/features/inbox/utils/constants";
import { useSandboxNavigation } from "@/features/sandbox/hooks/use-sandbox-navigation";
import { useSandboxProblems } from "@/features/sandbox/hooks/use-sandbox-problems";
import { useSandboxRefresh } from "@/features/sandbox/hooks/use-sandbox-refresh";

import { CHATS_TAB_COPY } from "../utils/content";
import type { Conversation } from "../utils/conversations";
import { useChatMenu } from "./use-chat-menu";
import { useChatRemoval } from "./use-chat-removal";
import { useChatNavigation } from "./use-chat-navigation";
import { useChatSelection } from "./use-chat-selection";
import { useChatsStatus } from "./use-chats-status";
import { useConversations } from "./use-conversations";

export function useChatsTab() {
  const nav = useSandboxNavigation();
  const { openTarget } = useChatNavigation();
  const status = useChatsStatus();
  const { refreshing, refresh } = useSandboxRefresh();
  const unread = (useInbox().data?.unreadCount ?? 0) > 0;
  const onStarted = useCallback((run: AgentRun) => nav.agentRun(run.id), [nav]);
  const projectOptions = useProjectOptions();
  const composer = useChatComposer({ projectOptions, onStarted });
  const list = useConversations({ onProjectChange: composer.followProject });
  const problems = useSandboxProblems(list.error);
  const removal = useChatRemoval();
  const { removeAll } = removal;
  const clearAll = useCallback(() => removeAll(list.visible), [removeAll, list.visible]);
  const selection = useChatSelection(list.items);
  const menu = useChatMenu({ selection, remove: removal.remove });
  const { active: selecting, toggle } = selection;
  const { open: openMenu } = menu;
  const open = useCallback(
    (item: Conversation) => (selecting ? toggle(item) : openTarget(item.target)),
    [selecting, toggle, openTarget],
  );
  const longPress = useCallback((item: Conversation) => (selecting ? toggle(item) : openMenu(item)), [selecting, toggle, openMenu]);

  const actions = useMemo<HeaderAction[]>(
    () => [
      { id: "inbox", icon: TrayIcon, label: unread ? CHATS_TAB_COPY.inboxUnread : CHATS_TAB_COPY.inbox, badge: unread, onPress: () => router.push(INBOX_ROUTE as Href) },
      { id: "compose", icon: PlusIcon, label: CHATS_TAB_COPY.newChat, onPress: () => nav.newAgentRun() },
    ],
    [unread, nav],
  );

  return {
    nav,
    list,
    problems,
    status,
    composer,
    actions,
    open,
    longPress,
    selection,
    menu,
    clearAll,
    refreshing,
    refresh,
    searchAction: list.searching
      ? { icon: XIcon, label: CHATS_TAB_COPY.searchClose }
      : { icon: MagnifyingGlassIcon, label: CHATS_TAB_COPY.searchOpen },
  };
}
