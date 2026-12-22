import { isApiError } from "@tesseract/client";
import type { ClaudeAccountList, ClaudeAccountProfile } from "@tesseract/protocol";

import type { ComposerOption } from "@/features/chat/utils/options";
import { capitalize, pluralize } from "@/features/sandbox/utils/format";

export const DEFAULT_ACCOUNT_CHOICE = "default";

export const CLAUDE_ACCOUNTS_COPY = {
  screenTitle: "Claude accounts",
  screenSubtitle: "Which Claude Code login this machine uses",
  accountsTitle: "Accounts",
  accountsFootnote: "Tap an account to make it the default. A project can pick its own account.",
  accountsLoading: "Loading Claude accounts…",
  accountsFailed: "Couldn't load the Claude accounts",
  statusTitle: "Primary sign-in",
  statusLoading: "Checking Claude sign-in…",
  statusFailed: "Couldn't check the Claude sign-in",
  retry: "Try again",
  unsupported: "This machine can't switch Claude accounts yet. Update Tesseract on it to pick an account.",
  hostTitle: "Credentials come from the host",
  hostMessage:
    "Each account is a Claude Code config folder on the host machine (~/.claude, ~/.claude-<name>) linked into the sandbox. Log in on the host with claude, claude-work and so on, then pull to refresh. A long-lived token saved in the desktop app's Claude settings shows up as claude-token. Switching here never changes the host's login.",
  directTitle: "Credentials come from this computer",
  directMessage:
    "Each account is a Claude Code config folder on the computer (~/.claude, ~/.claude-<name>). Log in there with claude, then pull to refresh. Switching here never changes the computer's login.",
  defaultValue: "Default",
  switching: "Switching…",
  saving: "Saving…",
  notLinked: "Not available on this machine",
  notSignedIn: "Not signed in",
  signedIn: "Signed in",
  tokenAccount: "Long-lived token",
  projectSection: "Claude",
  projectRow: "Claude account",
  projectSheetFootnote: "Claude runs and sessions in this project sign in with this account.",
  profileTitle: "Claude accounts",
  profileSwitch: "Switch accounts",
  composerSheet: "Claude account",
  composerProjectFootnote: "This project's chats use this account from now on. An open chat asks before it is copied over.",
  composerDefaultFootnote: "Chats without a project of their own use this account from now on. New logins on the computer (claude-<name>) show up here.",
} as const;

export const credentialsNotice = (onHost: boolean) =>
  onHost
    ? { title: CLAUDE_ACCOUNTS_COPY.directTitle, message: CLAUDE_ACCOUNTS_COPY.directMessage }
    : { title: CLAUDE_ACCOUNTS_COPY.hostTitle, message: CLAUDE_ACCOUNTS_COPY.hostMessage };

export type ClaudeAccountRowView = {
  id: string;
  label: string;
  detail: string;
  value?: string;
  selected: boolean;
  disabled: boolean;
};

const join = (parts: (string | null | undefined)[]) => parts.filter(Boolean).join(" · ");

export const isClaudeAccountsUnsupported = (error: unknown): boolean => isApiError(error, "not_found");

export const findClaudeAccount = (list: ClaudeAccountList, id: string): ClaudeAccountProfile | undefined =>
  list.accounts.find((account) => account.id === id);

export function claudeAccountDetail(profile: ClaudeAccountProfile): string {
  if (profile.kind === "token") return CLAUDE_ACCOUNTS_COPY.tokenAccount;
  if (!profile.present) return CLAUDE_ACCOUNTS_COPY.notLinked;
  if (!profile.loggedIn) return CLAUDE_ACCOUNTS_COPY.notSignedIn;
  const { account, subscriptionType } = profile;
  return (
    join([
      account?.email ?? account?.displayName,
      account?.organization,
      subscriptionType ? capitalize(subscriptionType) : null,
    ]) || CLAUDE_ACCOUNTS_COPY.signedIn
  );
}

export function claudeAccountRows(list: ClaudeAccountList, pendingId: string | null): ClaudeAccountRowView[] {
  const selectedId = pendingId ?? list.defaultAccountId;
  return list.accounts.map((profile) => ({
    id: profile.id,
    label: profile.id,
    detail: profile.kind === "token" ? claudeAccountDetail(profile) : join([claudeAccountDetail(profile), profile.configDir]),
    value:
      profile.id === pendingId
        ? CLAUDE_ACCOUNTS_COPY.switching
        : profile.id === list.defaultAccountId
          ? CLAUDE_ACCOUNTS_COPY.defaultValue
          : undefined,
    selected: profile.id === selectedId,
    disabled: !profile.present,
  }));
}

export function claudeAccountsSummary(list: ClaudeAccountList): string {
  const profile = findClaudeAccount(list, list.defaultAccountId);
  const current = profile?.account?.email ?? list.defaultAccountId;
  if (list.accounts.length < 2) return current;
  return join([current, `${CLAUDE_ACCOUNTS_COPY.profileSwitch} (${pluralize(list.accounts.length, "account")})`]);
}

export const projectAccountChoice = (accountId: string | null): string => accountId ?? DEFAULT_ACCOUNT_CHOICE;

export const accountIdForChoice = (choice: string): string | null =>
  choice === DEFAULT_ACCOUNT_CHOICE ? null : choice;

const defaultChoiceLabel = (list: ClaudeAccountList) => `${CLAUDE_ACCOUNTS_COPY.defaultValue} (${list.defaultAccountId})`;

export function projectAccountOptions(list: ClaudeAccountList): ComposerOption[] {
  const fallback = findClaudeAccount(list, list.defaultAccountId);
  return [
    {
      id: DEFAULT_ACCOUNT_CHOICE,
      label: defaultChoiceLabel(list),
      description: fallback ? claudeAccountDetail(fallback) : undefined,
    },
    ...list.accounts.map((profile) => ({
      id: profile.id,
      label: profile.id,
      description: claudeAccountDetail(profile),
      disabled: !profile.present,
    })),
  ];
}

export function projectAccountSummary(accountId: string | null, list: ClaudeAccountList | undefined): string {
  if (!list) return accountId ?? CLAUDE_ACCOUNTS_COPY.defaultValue;
  const profile = findClaudeAccount(list, accountId ?? list.defaultAccountId);
  return join([accountId ?? defaultChoiceLabel(list), profile ? claudeAccountDetail(profile) : null]);
}

/** Short chip label: `claude-work` → `work`; the primary stays `claude`. */
export const composerAccountLabel = (id: string): string => (id.startsWith("claude-") ? id.slice("claude-".length) : id);

/** The account a chat in `project` (or without one) runs with. */
export const composerAccountId = (list: ClaudeAccountList, projectAccountId: string | null): string =>
  projectAccountId ?? list.defaultAccountId;

export function composerAccountOptions(list: ClaudeAccountList): ComposerOption[] {
  return list.accounts.map((profile) => ({
    id: profile.id,
    label: profile.id,
    description: claudeAccountDetail(profile),
    badge: profile.id === list.defaultAccountId ? CLAUDE_ACCOUNTS_COPY.defaultValue : undefined,
    disabled: !profile.present,
  }));
}
