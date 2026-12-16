import { useCallback, useMemo, useState } from "react";
import { CheckSquareIcon, GavelIcon, TrashIcon } from "phosphor-react-native";

import type { MenuItem } from "@/components/ui/menu";
import { SELECTION_COPY } from "@/features/verdicts/utils/content";
import { canSelect } from "@/features/verdicts/utils/selection";

import { CHATS_TAB_COPY } from "../utils/content";
import type { Conversation } from "../utils/conversations";
import type { ChatSelectionState } from "./use-chat-selection";

type ChatMenuActions = {
  selection: ChatSelectionState;
  remove: (item: Conversation) => void;
};

/** Long press on a chat: select it, watch it with a verdict or delete it. */
export function useChatMenu({ selection, remove }: ChatMenuActions) {
  const [target, setTarget] = useState<Conversation | null>(null);
  const [visible, setVisible] = useState(false);
  const open = useCallback((item: Conversation) => {
    setTarget(item);
    setVisible(true);
  }, []);
  const close = useCallback(() => setVisible(false), []);
  const { start, watch } = selection;

  const items = useMemo<MenuItem[]>(() => {
    if (!target) return [];
    const selectable = canSelect(target);
    const unavailable = selectable ? undefined : SELECTION_COPY.unavailable;
    return [
      { id: "select", label: SELECTION_COPY.select, icon: CheckSquareIcon, disabled: !selectable, detail: unavailable, onPress: () => start(target) },
      { id: "verdict", label: SELECTION_COPY.watch, icon: GavelIcon, disabled: !selectable, detail: unavailable, onPress: () => watch(target) },
      ...(target.state === "running"
        ? []
        : [{ id: "delete", label: CHATS_TAB_COPY.delete, icon: TrashIcon, destructive: true, onPress: () => remove(target) }]),
    ];
  }, [target, start, watch, remove]);

  return { visible, title: target?.title ?? SELECTION_COPY.chatMenu, items, open, close };
}

export type ChatMenuState = ReturnType<typeof useChatMenu>;
