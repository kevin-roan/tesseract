import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { AGENT_SESSION_ID_PATTERN, CLAUDE_OAUTH_TOKEN_PATTERN, CLAUDE_TOKEN_ACCOUNT_ID, type ClaudeAccountList, type ClaudeAccountProfile, type CopiedClaudeSession } from "@tesseract/protocol";
import type { ClaudeAccountDir, Config } from "../config";
import { badRequest, notFound, unavailable } from "../core/errors";
import type { Env } from "../core/exec";
import type { Repositories } from "../db/repositories";
import { nowIso } from "../core/time";
import { expiresAtIso, isObject, mapAccount, readJson, text } from "./claude-auth";

/** A chat's transcript in one account dir. */
type SessionCopy = { configDir: string; dirName: string; mtimeMs: number; size: number };

/** A copied transcript keeps its source's mtime, give or take the precision the filesystem stores. */
const SAME_COPY_MS = 1000;

export type ClaudeAccountResolver = Pick<ClaudeAccountService, "resolve" | "transcriptPath">;

export const DEFAULT_ACCOUNT_SETTING = "claude.defaultAccount";

/** The long-lived token of the `claude-token` account, in the data dir (0600). */
export const CLAUDE_TOKEN_FILE = "claude-oauth-token";

/** Credentials Claude Code prefers over its config dir's login; they belong to the primary account. */
export const CLAUDE_ENV_CREDENTIALS = ["CLAUDE_CODE_OAUTH_TOKEN", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"] as const;

/** `base` set up for `account`: another account's dir must log in with its own credentials, not the primary's env token. */
export function claudeAccountEnv(account: ClaudeAccountDir, base: Env): Env {
  if (Object.keys(account.env).length === 0) return base;
  const env = { ...base };
  for (const name of CLAUDE_ENV_CREDENTIALS) delete env[name];
  return { ...env, ...account.env };
}

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * The host's Claude Code config dirs linked into the sandbox, plus the `claude-token` account when a long-lived
 * token is stored (the primary's dir, signed in with that token), and which one each project runs with.
 */
export class ClaudeAccountService {
  constructor(
    private readonly config: Config,
    private readonly repos: Repositories,
  ) {}

  get primary(): ClaudeAccountDir {
    return this.config.claudeAccounts[0]!;
  }

  private get tokenFile(): string {
    return join(this.config.dataDir, CLAUDE_TOKEN_FILE);
  }

  /** The stored long-lived token, or null. */
  private token(): string | null {
    try {
      const token = readFileSync(this.tokenFile, "utf8").trim();
      return CLAUDE_OAUTH_TOKEN_PATTERN.test(token) ? token : null;
    } catch {
      return null;
    }
  }

  /** The `claude-token` account: the primary's config dir (settings, CLAUDE.md, sessions) with the token instead of its login. */
  private tokenAccount(): ClaudeAccountDir | null {
    const token = this.token();
    if (token === null || this.config.claudeAccounts.some((account) => account.id === CLAUDE_TOKEN_ACCOUNT_ID)) return null;
    const { configDir, globalConfig } = this.primary;
    // No CLAUDE_CONFIG_DIR: setting it would move the global config from `~/.claude.json` into the dir.
    return { id: CLAUDE_TOKEN_ACCOUNT_ID, configDir, globalConfig, env: { CLAUDE_CODE_OAUTH_TOKEN: token } };
  }

  /** Configured accounts, then the token account. */
  accounts(): ClaudeAccountDir[] {
    const token = this.tokenAccount();
    return token ? [...this.config.claudeAccounts, token] : this.config.claudeAccounts;
  }

  find(id: string): ClaudeAccountDir | null {
    return this.accounts().find((account) => account.id === id) ?? null;
  }

  /** Accounts on the primary's dir (the primary and the token account) work before Claude creates it. */
  private sharesPrimaryDir(account: ClaudeAccountDir): boolean {
    return account.configDir === this.primary.configDir;
  }

  present(account: ClaudeAccountDir): boolean {
    return isDirectory(account.configDir);
  }

  /** Stores the long-lived token (`claude setup-token`); the `claude-token` account appears in the list. */
  setToken(token: string): ClaudeAccountList {
    if (!CLAUDE_OAUTH_TOKEN_PATTERN.test(token)) throw badRequest("The Claude token must be printable ASCII without spaces");
    mkdirSync(this.config.dataDir, { recursive: true, mode: 0o700 });
    const temp = `${this.tokenFile}.${process.pid}.tmp`;
    writeFileSync(temp, `${token}\n`, { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, this.tokenFile);
    return this.list();
  }

  /** Forgets the token; the default falls back to the primary when it was the token account. */
  clearToken(): ClaudeAccountList {
    rmSync(this.tokenFile, { force: true });
    if (this.repos.setting(DEFAULT_ACCOUNT_SETTING) === CLAUDE_TOKEN_ACCOUNT_ID) this.repos.deleteSetting(DEFAULT_ACCOUNT_SETTING);
    return this.list();
  }

  defaultId(): string {
    const stored = this.repos.setting(DEFAULT_ACCOUNT_SETTING);
    return stored !== null && this.find(stored) ? stored : this.primary.id;
  }

  list(): ClaudeAccountList {
    return { defaultAccountId: this.defaultId(), accounts: this.accounts().map((account) => this.profile(account)) };
  }

  setDefault(id: string): ClaudeAccountList {
    this.requireUsable(id);
    this.repos.saveSetting(DEFAULT_ACCOUNT_SETTING, id, nowIso());
    return this.list();
  }

  /** Throws unless `id` is a configured account whose dir is linked into the sandbox (Claude creates the primary one itself). */
  requireUsable(id: string): ClaudeAccountDir {
    const account = this.find(id);
    if (!account) throw notFound(`Claude account ${id} not found`);
    if (!this.sharesPrimaryDir(account) && !this.present(account)) throw badRequest(`Claude account ${id} is not linked into the sandbox (${account.configDir} is missing)`);
    return account;
  }

  /** The project's pinned account, or null to follow the default; a pin to an account no longer configured is forgotten. */
  projectAccountId(projectId: string): string | null {
    const stored = this.repos.projectClaudeAccount(projectId);
    if (stored === null || this.find(stored)) return stored;
    this.repos.setProjectClaudeAccount(projectId, null, nowIso());
    return null;
  }

  /** Id of the account `projectId` runs with: the project's pick, else the default. */
  selectedId(projectId: string | null): string {
    return (projectId === null ? null : this.projectAccountId(projectId)) ?? this.defaultId();
  }

  /**
   * The account a new Claude process uses: the project's, else the default. A resumed session stays on the
   * account whose dir holds its newest transcript, so switching accounts never moves a chat by itself: the user
   * chooses to bring it over with `copySession`.
   */
  resolve(projectId: string | null, sessionId?: string): ClaudeAccountDir {
    const id = this.selectedId(projectId);
    const account = this.find(id) ?? this.primary;
    if (!this.sharesPrimaryDir(account) && !this.present(account)) throw unavailable(`Claude account ${id} is not linked into the sandbox (${account.configDir} is missing)`);
    if (sessionId === undefined) return account;
    const newest = this.newestCopy(sessionId, account.configDir);
    if (!newest || newest.configDir === account.configDir) return account;
    return this.config.claudeAccounts.find((candidate) => candidate.configDir === newest.configDir) ?? account;
  }

  /**
   * Copies one chat (`<dir>/projects/<cwd>/<sessionId>.jsonl` and its `<sessionId>/` subagent dir) from the
   * account dir with its newest transcript into `accountId`'s, between folders on this machine only. The source
   * stays as it was; nothing else of either account (settings, CLAUDE.md, memory, other chats) is touched.
   */
  copySession(sessionId: string, accountId: string): CopiedClaudeSession {
    if (!AGENT_SESSION_ID_PATTERN.test(sessionId)) throw badRequest("Not a Claude session id");
    const target = this.requireUsable(accountId);
    const newest = this.newestCopy(sessionId, target.configDir);
    if (!newest) throw notFound(`No Claude chat with id ${sessionId}`);
    const owner = (configDir: string) => this.config.claudeAccounts.find((account) => account.configDir === configDir)?.id ?? null;
    const result = { sessionId, fromAccountId: owner(newest.configDir), accountId: target.id };
    if (newest.configDir === target.configDir) return { ...result, copied: false };
    const from = join(newest.configDir, "projects", newest.dirName);
    const to = join(target.configDir, "projects", newest.dirName);
    try {
      mkdirSync(to, { recursive: true, mode: 0o700 });
      for (const name of [`${sessionId}.jsonl`, sessionId]) {
        rmSync(join(to, name), { recursive: true, force: true });
        if (existsSync(join(from, name))) cpSync(join(from, name), join(to, name), { recursive: true, preserveTimestamps: true });
      }
    } catch (error) {
      throw unavailable(`Could not copy Claude chat ${sessionId} to account ${target.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
    return { ...result, copied: true };
  }

  /** The newest transcript of `sessionId` across the accounts. */
  transcriptPath(sessionId: string): string | null {
    const copy = this.newestCopy(sessionId, this.primary.configDir);
    return copy ? join(copy.configDir, "projects", copy.dirName, `${sessionId}.jsonl`) : null;
  }

  /** The newest transcript of `sessionId`; `preferDir`'s on a tie (a copy keeps its source's mtime). */
  private newestCopy(sessionId: string, preferDir: string): SessionCopy | null {
    const copies = this.sessionCopies(sessionId);
    const newest = copies[0];
    if (!newest) return null;
    const same = (copy: SessionCopy) => copy.mtimeMs >= newest.mtimeMs || (copy.size === newest.size && newest.mtimeMs - copy.mtimeMs < SAME_COPY_MS);
    return copies.find((copy) => copy.configDir === preferDir && same(copy)) ?? newest;
  }

  /** Every account dir's transcript of `sessionId`, newest first. */
  private sessionCopies(sessionId: string): SessionCopy[] {
    const file = `${sessionId}.jsonl`;
    const copies: SessionCopy[] = [];
    for (const configDir of new Set(this.config.claudeAccounts.map((account) => account.configDir))) {
      const projects = join(configDir, "projects");
      let dirs: string[];
      try {
        dirs = readdirSync(projects);
      } catch {
        continue;
      }
      for (const dirName of dirs) {
        try {
          const stat = statSync(join(projects, dirName, file));
          if (stat.isFile()) copies.push({ configDir, dirName, mtimeMs: stat.mtimeMs, size: stat.size });
        } catch {
          // Not in this folder.
        }
      }
    }
    return copies.sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  private profile(account: ClaudeAccountDir): ClaudeAccountProfile {
    if (account.id === CLAUDE_TOKEN_ACCOUNT_ID && account.env.CLAUDE_CODE_OAUTH_TOKEN) {
      const present = this.present(account);
      return {
        id: account.id,
        kind: "token",
        primary: false,
        present: true,
        loggedIn: true,
        account: null,
        subscriptionType: null,
        credentialsExpiresAt: null,
        settingsPresent: present && existsSync(join(account.configDir, "settings.json")),
        configDir: account.configDir,
      };
    }
    const present = this.present(account);
    const credentials = present ? readJson(join(account.configDir, ".credentials.json")).value : null;
    const oauth = isObject(credentials?.claudeAiOauth) ? credentials.claudeAiOauth : null;
    const loggedIn = text(oauth?.accessToken) !== null;
    return {
      id: account.id,
      kind: "config_dir",
      primary: account === this.primary,
      present,
      loggedIn,
      account: present ? mapAccount(readJson(account.globalConfig).value?.oauthAccount) : null,
      subscriptionType: loggedIn ? text(oauth?.subscriptionType) : null,
      credentialsExpiresAt: loggedIn ? expiresAtIso(oauth?.expiresAt) : null,
      settingsPresent: present && existsSync(join(account.configDir, "settings.json")),
      configDir: account.configDir,
    };
  }
}
