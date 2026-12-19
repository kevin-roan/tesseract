import { TesseractClient } from "@tesseract/client";
import { resolveConnection } from "../../src/core/syncback";
import { emit, guarded, usageError } from "../io";
import { CLI_LABELS } from "../labels";
import { defineCommand, EXIT, type CliContext } from "../types";

const FLAG = "gemini-key";
const MODEL_FLAG = "gemini-model";
const LABELS = CLI_LABELS.gemini;

async function run(context: CliContext): Promise<number> {
  const key = context.values.get(FLAG)?.trim();
  if (!key) usageError(LABELS.missingKey);
  const config = await resolveConnection({ env: context.env, configFile: context.runtime.configFile }, context.io);
  if (!config) return EXIT.error;
  const client = new TesseractClient({ baseUrl: config.apiUrl, token: config.token });
  const status = await client.updateStt({ geminiApiKey: key }, { signal: context.signal });
  emit(context, { ok: true, sandbox: config.name || config.apiUrl, model: status.gemini.model }, (result) => [
    LABELS.saved(result.sandbox),
  ]);
  return EXIT.ok;
}

export const geminiKeyFlag = defineCommand({
  name: "--gemini-key",
  trigger: { flag: FLAG },
  summary: CLI_LABELS.help.geminiKey,
  hostSummary: CLI_LABELS.hostHelp.geminiKey,
  usage: [LABELS.usage],
  valueFlags: [FLAG],
  run: (context) => guarded(context, () => run(context)),
});

async function runModel(context: CliContext): Promise<number> {
  const model = context.values.get(MODEL_FLAG)?.trim();
  if (!model) usageError(LABELS.missingModel);
  const config = await resolveConnection({ env: context.env, configFile: context.runtime.configFile }, context.io);
  if (!config) return EXIT.error;
  const client = new TesseractClient({ baseUrl: config.apiUrl, token: config.token });
  // "default" forgets the saved model and goes back to the sandbox default.
  const status = await client.updateStt({ geminiModel: model === "default" ? null : model }, { signal: context.signal });
  emit(context, { ok: true, sandbox: config.name || config.apiUrl, model: status.gemini.model }, (result) => [
    LABELS.modelSaved(result.sandbox, result.model),
  ]);
  return EXIT.ok;
}

export const geminiModelFlag = defineCommand({
  name: "--gemini-model",
  trigger: { flag: MODEL_FLAG },
  summary: CLI_LABELS.help.geminiModel,
  hostSummary: CLI_LABELS.hostHelp.geminiModel,
  usage: [LABELS.modelUsage],
  valueFlags: [MODEL_FLAG],
  run: (context) => guarded(context, () => runModel(context)),
});
