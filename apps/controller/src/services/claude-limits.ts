import { join } from "node:path";
import type { ClaudeAccountLimits, ClaudeLimit, ClaudeLimits } from "@tesseract/protocol";
import type { ClaudeAccountDir } from "../config";
import { errorMessage } from "../core/errors";
import { nowIso } from "../core/time";
import type { ClaudeAccountService } from "./claude-accounts";
import { isObject, readJson, text } from "./claude-auth";

/** Anthropic's (unofficial) endpoint behind Claude Code's `/usage`. */
export const CLAUDE_USAGE_URL = "https://api.anthropic.com/api/oauth/usage";
const CACHE_MS = 60_000;
const TIMEOUT_MS = 10_000;

export type LimitsFetch = (url: string, init: { headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;

function limitOf(value: unknown): ClaudeLimit | null {
  if (!isObject(value) || typeof value.utilization !== "number" || !Number.isFinite(value.utilization)) return null;
  const resets = typeof value.resets_at === "string" && !Number.isNaN(Date.parse(value.resets_at)) ? new Date(value.resets_at).toISOString() : null;
  return { utilization: Math.max(0, value.utilization), resetsAt: resets };
}

/** The plan limits of every Claude account that is signed in with a subscription, cached for a minute. */
export class ClaudeLimitsService {
  private cache: { at: number; value: ClaudeLimits } | null = null;
  private inflight: Promise<ClaudeLimits> | null = null;

  constructor(
    private readonly accounts: Pick<ClaudeAccountService, "accounts">,
    private readonly fetchUsage: LimitsFetch = (url, init) => fetch(url, init),
    private readonly now: () => number = Date.now,
  ) {}

  async limits(): Promise<ClaudeLimits> {
    if (this.cache && this.now() - this.cache.at < CACHE_MS) return this.cache.value;
    this.inflight ??= this.load().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async load(): Promise<ClaudeLimits> {
    const accounts = await Promise.all(this.accounts.accounts().map((account) => this.forAccount(account)));
    const value = { fetchedAt: nowIso(), accounts };
    this.cache = { at: this.now(), value };
    return value;
  }

  private async forAccount(account: ClaudeAccountDir): Promise<ClaudeAccountLimits> {
    const empty = { accountId: account.id, session: null, weekly: null, weeklyOpus: null, weeklySonnet: null };
    const credentials = readJson(join(account.configDir, ".credentials.json")).value;
    const oauth = isObject(credentials?.claudeAiOauth) ? credentials.claudeAiOauth : null;
    const token = account.env.CLAUDE_CODE_OAUTH_TOKEN ? null : text(oauth?.accessToken);
    if (!token) return { ...empty, error: "Not signed in with a Claude subscription" };
    const expiresAt = typeof oauth?.expiresAt === "number" ? oauth.expiresAt : null;
    if (expiresAt !== null && expiresAt < this.now()) return { ...empty, error: "Sign-in expired; run Claude Code once to refresh it" };
    try {
      const response = await this.fetchUsage(CLAUDE_USAGE_URL, {
        headers: { Authorization: `Bearer ${token}`, "anthropic-beta": "oauth-2025-04-20", Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) return { ...empty, error: `Usage lookup failed (${response.status})` };
      const body: unknown = await response.json();
      if (!isObject(body)) return { ...empty, error: "Unexpected usage response" };
      return {
        ...empty,
        session: limitOf(body.five_hour),
        weekly: limitOf(body.seven_day),
        weeklyOpus: limitOf(body.seven_day_opus),
        weeklySonnet: limitOf(body.seven_day_sonnet),
        error: null,
      };
    } catch (error) {
      return { ...empty, error: errorMessage(error) };
    }
  }
}
