import type { ClaudeAccountList } from "@tesseract/protocol";

import type { ChooseOptions } from "@/lib/confirm";

import { findClaudeAccount } from "./accounts";

export const CARRY_COPY = {
  copied: (to: string) => `Chat copied to ${to}`,
  failed: (error: string) => `Couldn't copy the chat: ${error}`,
} as const;

export const carryQuestion = (from: string, to: string): ChooseOptions => ({
  title: `Copy this chat to ${to}?`,
  message: `This chat is in the ${from} account. The copy is made on your computer and the original stays in ${from}. If you continue in ${to}, Claude receives this chat's history, including any code in it, under that account.`,
  primaryLabel: "Copy chat",
  secondaryLabel: `Keep on ${from}`,
});

/** Logins that share a config folder (the primary and `claude-token`) already share their chats. */
export function needsCarry(list: ClaudeAccountList, from: string, to: string): boolean {
  const source = findClaudeAccount(list, from);
  const target = findClaudeAccount(list, to);
  return source !== undefined && target !== undefined && source.configDir !== target.configDir;
}
