import type { TabBarItem } from "@/components/ui/tab-bar";
import { useInbox } from "@/features/inbox/hooks/use-inbox";

import { APP_TABS } from "../utils/tabs";

type TabRoute = { key: string; name: string };

export type TabNavigation = {
  state: { index: number; routes: readonly TabRoute[] };
  navigation: {
    emit: (event: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
    navigate: (name: string) => void;
  };
};

export function useTabItems({ state, navigation }: TabNavigation): TabBarItem[] {
  const unread = (useInbox().data?.unreadCount ?? 0) > 0;

  return state.routes.flatMap((route, index) => {
    const tab = APP_TABS.find(({ name }) => name === route.name);
    if (!tab) return [];
    const focused = state.index === index;
    return {
      key: tab.name,
      label: tab.label,
      icon: tab.icon,
      focused,
      badge: tab.name === "index" && unread,
      onPress: () => {
        const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
        if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
      },
    };
  });
}
