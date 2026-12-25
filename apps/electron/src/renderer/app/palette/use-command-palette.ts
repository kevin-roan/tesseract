import { useCallback, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { PALETTE_RECENT_LIMIT } from "./constants";
import { PALETTE_GROUP_ORDER, PALETTE_LABELS } from "./labels";
import { flattenSections, searchCommands } from "./model";
import { registeredCommands, usePaletteRegistry } from "./registry";
import { usePaletteStore } from "./store";
import { useBuiltinCommands } from "./use-builtin-commands";
import { useMessageSearch } from "./use-message-search";
import { usePaletteNavigation } from "./use-palette-navigation";
import { useConversationCommands } from "./use-conversation-commands";
import { useProjectCommands } from "./use-project-commands";

export function useCommandPalette() {
  const { open, mode, query, recent, inMessages, setQuery, toggleMessages, close, remember } = usePaletteStore(
    useShallow((state) => ({
      open: state.open,
      mode: state.mode,
      query: state.query,
      recent: state.recent,
      inMessages: state.inMessages,
      setQuery: state.setQuery,
      toggleMessages: state.toggleMessages,
      close: state.close,
      remember: state.remember,
    })),
  );
  const builtin = useBuiltinCommands();
  const searching = mode === "conversations";
  const projects = useProjectCommands(open && !searching);
  const conversations = useConversationCommands(open && searching);
  const messages = useMessageSearch(open && searching && inMessages, query);
  const registry = usePaletteRegistry(useShallow((state) => ({ sources: state.sources, order: state.order })));
  const commands = useMemo(
    () => (searching ? conversations : [...builtin, ...projects, ...registeredCommands(registry)]),
    [searching, conversations, builtin, projects, registry],
  );
  const listed = useMemo(
    () =>
      searching
        ? searchCommands(commands, query)
        : searchCommands(commands, query, { recent, recentGroup: PALETTE_LABELS.groups.recent, groupOrder: PALETTE_GROUP_ORDER }),
    [searching, commands, query, recent],
  );
  const sections = useMemo(() => {
    const shown = new Set(flattenSections(listed).map((result) => result.command.id));
    const more = messages.results.filter((result) => !shown.has(result.command.id));
    return more.length > 0 ? [...listed, { group: PALETTE_LABELS.groups.messages, results: more }] : listed;
  }, [listed, messages.results]);
  const results = useMemo(() => flattenSections(sections), [sections]);

  const select = useCallback(
    (index: number) => {
      const result = results[index];
      if (!result) return;
      if (!searching) remember(result.command.id, PALETTE_RECENT_LIMIT);
      close();
      result.command.run();
    },
    [close, remember, results, searching],
  );

  const navigation = usePaletteNavigation(results.length, query, select);
  const searchedMessages = searching && inMessages && query.trim() !== "";
  const status = messages.status ?? (searchedMessages && listed.length > 0 && sections === listed ? PALETTE_LABELS.messagesNone : null);
  return { open, mode, query, setQuery, inMessages, toggleMessages, status, close, sections, results, select, ...navigation };
}
