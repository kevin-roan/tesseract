import { TesseractClient } from "@tesseract/client";
import { readConfig, updateConfig } from "../../src/core/config";
import { resolveConnection } from "../../src/core/syncback";
import { IpcError } from "../../src/shared/ipc-types";
import { configValue, isSecretKey, redactConfig, setConfigValue, unsetConfigValue } from "../config-keys";
import { REDACTED_VALUE } from "../constants";
import { emit, guarded, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { defineCommand, EXIT, type CliContext } from "../types";

const LABELS = CLI_LABELS.config;

export function formatValue(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return JSON.stringify(value, null, 2).split("\n");
}

// The Gemini model is stored on the sandbox controller, not in the local config file.
const GEMINI_MODEL_KEY = "geminiModel";

async function geminiClient(context: CliContext): Promise<TesseractClient | null> {
  const config = await resolveConnection({ env: context.env, configFile: context.runtime.configFile }, context.io);
  return config ? new TesseractClient({ baseUrl: config.apiUrl, token: config.token }) : null;
}

async function setGeminiModel(context: CliContext, model: string | null): Promise<number> {
  const client = await geminiClient(context);
  if (!client) return EXIT.error;
  const status = await client.updateStt({ geminiModel: model }, { signal: context.signal });
  emit(context, { ok: true, key: GEMINI_MODEL_KEY, value: status.gemini.model }, () => [LABELS.geminiModelSaved(status.gemini.model)]);
  return EXIT.ok;
}

async function get(context: CliContext): Promise<number> {
  const data = await readConfig(context.runtime.configFile);
  const reveal = context.flags.has("reveal");
  const key = context.args[1];
  if (!key) {
    emit(context, reveal ? data : redactConfig(data), formatValue);
    return EXIT.ok;
  }
  if (key === GEMINI_MODEL_KEY) {
    const client = await geminiClient(context);
    if (!client) return EXIT.error;
    emit(context, (await client.stt({ signal: context.signal })).gemini.model, formatValue);
    return EXIT.ok;
  }
  const value = configValue(data, key);
  if (value === undefined) throw new IpcError("not_found", LABELS.missingKey(key));
  emit(context, isSecretKey(key) && !reveal ? REDACTED_VALUE : value, formatValue);
  return EXIT.ok;
}

async function set(context: CliContext): Promise<number> {
  const [, key, raw] = context.args;
  if (!key) usageError(CLI_LABELS.missingArgument("config set", "<key>"));
  if (raw === undefined) usageError(CLI_LABELS.missingArgument("config set", "<value>"));
  if (key === GEMINI_MODEL_KEY) {
    const model = raw.trim();
    if (!model) usageError(LABELS.invalid(key, LABELS.expected.text));
    return setGeminiModel(context, model === "default" ? null : model);
  }
  const force = context.flags.has("force");
  await updateConfig(context.runtime.configFile, (data) => setConfigValue(data, key, raw, context.runtime.paths, force));
  emit(context, { ok: true, key }, () => [LABELS.saved(key)]);
  return EXIT.ok;
}

async function unset(context: CliContext): Promise<number> {
  const key = context.args[1];
  if (!key) usageError(CLI_LABELS.missingArgument("config unset", "<key>"));
  if (key === GEMINI_MODEL_KEY) return setGeminiModel(context, null);
  await updateConfig(context.runtime.configFile, (data) => unsetConfigValue(data, key, context.runtime.paths));
  emit(context, { ok: true, key }, () => [LABELS.removed(key)]);
  return EXIT.ok;
}

async function path(context: CliContext): Promise<number> {
  emit(context, { path: context.runtime.configFile }, (value) => [value.path]);
  return EXIT.ok;
}

const ACTIONS: Readonly<Record<string, (context: CliContext) => Promise<number>>> = { get, set, unset, path };

export default defineCommand({
  name: "config",
  trigger: { subcommand: "config" },
  summary: CLI_LABELS.summary.config,
  usage: CLI_LABELS.usageLines.config,
  flags: ["reveal", "force"],
  run: (context) =>
    guarded(context, async () => {
      const name = context.args[0] ?? "get";
      const action = ACTIONS[name];
      if (!action) usageError(CLI_LABELS.unknownSubcommand("config", name));
      return action(context);
    }),
});
