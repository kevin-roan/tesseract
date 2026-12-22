import { useEffect, useMemo, useState } from "react";
import { SLASH_HINT_LIMIT } from "./constants";
import { COMPOSER_LABELS } from "./labels";
import { commandHint, type ComposerHint, type FileMentions, fileHint, hintToken, insertHint, matchSkills, matchSlashCommands, type SlashCommand, wrapIndex } from "./model";

export interface ComposerHints {
  label: string;
  matches: ComposerHint[];
  message: string | null;
  open: boolean;
  activeIndex: number;
  typed(text: string, caret: number): void;
  caretMoved(caret: number): void;
  move(delta: number): void;
  accept(index?: number): { text: string; caret: number } | null;
  dismiss(): void;
}

export function useComposerHints(text: string, commands: readonly SlashCommand[] | undefined, files: FileMentions | undefined): ComposerHints {
  const [cursor, setCursor] = useState({ text, index: 0, dismissed: false });
  const [caret, setCaret] = useState<{ text: string; at: number } | null>(null);
  const state = cursor.text === text ? cursor : { text, index: 0, dismissed: false };
  const at = caret?.text === text ? caret.at : null;
  const token = useMemo(() => (at === null ? null : hintToken(text, at)), [text, at]);

  const search = files?.search;
  const fileQuery = token?.kind === "file" && !state.dismissed ? token.query : null;
  useEffect(() => search?.(fileQuery), [search, fileQuery]);

  const paths = files?.paths;
  const matches = useMemo(() => {
    if (token?.kind === "file") return (paths ?? []).slice(0, SLASH_HINT_LIMIT).map(fileHint);
    if (token?.kind === "skill") return matchSkills(token.query, commands ?? [], SLASH_HINT_LIMIT).map(commandHint);
    return matchSlashCommands(text, commands ?? [], SLASH_HINT_LIMIT).map(commandHint);
  }, [text, token, commands, paths]);
  const activeIndex = wrapIndex(state.index, matches.length);

  return {
    label: token?.kind === "file" ? COMPOSER_LABELS.fileHints : token?.kind === "skill" ? COMPOSER_LABELS.skillHints : COMPOSER_LABELS.slashHints,
    matches,
    message: fileQuery === null ? null : (files?.message ?? null),
    open: matches.length > 0 && !state.dismissed,
    activeIndex,
    typed: (next, position) => setCaret({ text: next, at: position }),
    caretMoved: (position) => {
      if (at !== null && position !== at) setCaret(null);
    },
    move: (delta) => setCursor({ ...state, index: wrapIndex(activeIndex + delta, matches.length) }),
    accept: (index = activeIndex) => {
      const match = matches[index];
      return match ? insertHint(text, token ?? { start: 0, end: text.length }, match.insert) : null;
    },
    dismiss: () => setCursor({ ...state, dismissed: true }),
  };
}
