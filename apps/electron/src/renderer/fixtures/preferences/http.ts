import { routePatterns, type ClaudeAccountList, type CreateSpeechScript, type SttStatus, type TtsStatus, type UpdateStt } from "@tesseract/protocol";
import { sampleClaudeAccountList, sampleClaudeAuthStatus, sampleSttStatus, sampleTtsStatus } from "@tesseract/protocol/fixtures";
import { isScenario } from "../scenario";
import { defineHttpFixtures, reply } from "../types";
import { GTK_PARITY_DEFAULT_ACCOUNT, PREFERENCES_SCENARIOS } from "./data";

export const SCENARIOS = PREFERENCES_SCENARIOS;

const rest = routePatterns.rest;
const NOT_FOUND = { error: { code: "not_found", message: "Not found" } };

let stt: SttStatus = sampleSttStatus;
let tts: TtsStatus = sampleTtsStatus;
let accounts: ClaudeAccountList = isScenario(PREFERENCES_SCENARIOS.gtkParity)
  ? { ...sampleClaudeAccountList, defaultAccountId: GTK_PARITY_DEFAULT_ACCOUNT }
  : sampleClaudeAccountList;

function currentStt(): SttStatus {
  if (isScenario(PREFERENCES_SCENARIOS.geminiSaved)) return { ...stt, gemini: { ...stt.gemini, configured: true, source: "settings" } };
  return stt;
}

function applyStt(body: UpdateStt): SttStatus {
  const gemini =
    body.geminiApiKey === undefined
      ? stt.gemini
      : { ...stt.gemini, configured: body.geminiApiKey !== null, source: body.geminiApiKey === null ? null : ("settings" as const) };
  stt = { ...stt, profile: body.profile ?? stt.profile, gemini };
  return stt;
}

export default defineHttpFixtures([
  { method: "GET", path: rest.tts, respond: () => (isScenario(PREFERENCES_SCENARIOS.outdated) ? reply(404, NOT_FOUND) : tts) },
  {
    method: "POST",
    path: rest.ttsVoiceInstall,
    respond: () => {
      tts = { ...tts, voices: tts.voices.map((voice) => ({ ...voice, installed: true })) };
      return tts;
    },
  },
  {
    method: "DELETE",
    path: rest.ttsVoice,
    respond: () => {
      tts = { ...tts, voices: tts.voices.map((voice) => ({ ...voice, installed: false })) };
      return tts;
    },
  },
  { method: "POST", path: rest.ttsScript, respond: ({ body }) => ({ text: (body as CreateSpeechScript).text }) },
  {
    method: "GET",
    path: rest.stt,
    respond: () => {
      if (isScenario(PREFERENCES_SCENARIOS.outdated)) return reply(404, NOT_FOUND);
      return currentStt();
    },
  },
  { method: "PUT", path: rest.stt, respond: (request) => applyStt(request.body as UpdateStt) },
  {
    method: "GET",
    path: rest.claudeAuth,
    respond: () => (isScenario(PREFERENCES_SCENARIOS.outdated) ? reply(404, NOT_FOUND) : sampleClaudeAuthStatus),
  },
  {
    method: "GET",
    path: rest.claudeAccounts,
    respond: () => (isScenario(PREFERENCES_SCENARIOS.outdated) ? reply(404, NOT_FOUND) : accounts),
  },
  {
    method: "PUT",
    path: rest.claudeDefaultAccount,
    respond: (request) => {
      const { accountId } = request.body as { accountId: string };
      accounts = { ...accounts, defaultAccountId: accountId };
      return accounts;
    },
  },
  {
    method: "PUT",
    path: rest.claudeToken,
    respond: () => {
      const primary = accounts.accounts.find((profile) => profile.primary);
      const token = { ...primary!, id: "claude-token", kind: "token" as const, primary: false, present: true, loggedIn: true, account: null, subscriptionType: null, credentialsExpiresAt: null };
      accounts = { ...accounts, accounts: [...accounts.accounts.filter((profile) => profile.kind !== "token"), token] };
      return accounts;
    },
  },
  {
    method: "DELETE",
    path: rest.claudeToken,
    respond: () => {
      const defaultAccountId = accounts.defaultAccountId === "claude-token" ? "claude" : accounts.defaultAccountId;
      accounts = { defaultAccountId, accounts: accounts.accounts.filter((profile) => profile.kind !== "token") };
      return accounts;
    },
  },
]);
