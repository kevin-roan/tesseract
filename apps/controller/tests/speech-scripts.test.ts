import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { AgentRun, ProviderModel, SpeechScript } from "@tesseract/protocol";
import { pickSmallModel } from "../src/services/providers/small-model";
import { cleanScript, scriptInput } from "../src/services/speech-scripts";
import { installFakeClaude, installFixture, makeTempDir, removeTempDirs, startTestController, waitFor, type TestController } from "./helpers";

const model = (id: string, efforts: string[] = [], hidden = false): ProviderModel => ({ id, label: id, efforts, hidden, favorite: false, custom: false });

describe("small models", () => {
  test("picks one by name, with little thinking", () => {
    expect(pickSmallModel([model("gpt-6"), model("gpt-6-mini", ["low", "high"])], "gpt-6")).toEqual({ model: "gpt-6-mini", effort: "low" });
    expect(pickSmallModel([model("flash-high"), model("flash-low")], undefined)).toEqual({ model: "flash-low" });
    expect(pickSmallModel([model("gpt-6-mini", [], true), model("gemini-pro")], "gpt-6")).toEqual({ model: "gpt-6" });
  });

  test("stays with the service of the chat's model", () => {
    const models = [model("other/x-mini"), model("anthropic/claude-haiku-5-5")];
    expect(pickSmallModel(models, "anthropic/claude-opus-5-6")).toEqual({ model: "anthropic/claude-haiku-5-5" });
    expect(pickSmallModel(models, undefined)).toEqual({});
  });

  test("falls back to the low level of the chat's model", () => {
    expect(pickSmallModel([model("hydrogen-high"), model("hydrogen-low")], "hydrogen-high")).toEqual({ model: "hydrogen-low" });
  });
});

describe("speech scripts", () => {
  let t: TestController;
  const script = (body: object) => t.json<SpeechScript>("POST", "/v1/tts/script", body);
  const finishedRun = async (body: object) => {
    const { id } = (await t.json<AgentRun>("POST", "/v1/agent/runs", body)).body;
    return waitFor(async () => {
      const run = (await t.json<AgentRun>("GET", `/v1/agent/runs/${id}`)).body;
      return run.state === "running" ? null : run;
    }, 10_000);
  };

  beforeAll(async () => {
    const bin = makeTempDir("speech-bin");
    t = await startTestController({
      env: { TESSERACT_CLAUDE_BIN: installFakeClaude(bin), TESSERACT_CODEX_BIN: installFixture(bin, "fake-codex.sh", "fake-codex") },
    });
  });
  afterAll(async () => {
    await t.stop();
    removeTempDirs();
  });

  test("cleans what is left of the markdown and gives the model the request", () => {
    expect(cleanScript("## Done\n- The **C#** `build` passes.")).toBe("Done The C# build passes.");
    expect(cleanScript(" \n")).toBeNull();
    expect(scriptInput("reply", "ask")).toContain("<request>\nask\n</request>");
  });

  test("retells a reply with Claude's small model", async () => {
    const run = await finishedRun({ prompt: "hello" });
    expect((await script({ text: "## Build\n- passes", runId: run.id })).body).toEqual({ text: "The build passes now." });
    expect((await script({ text: "## Build\n- passes", sessionId: "outside-1" })).body).toEqual({ text: "The build passes now." });
  });

  test("uses the provider the chat ran with", async () => {
    expect((await t.json("PATCH", "/v1/providers/codex", { enabled: true })).status).toBe(200);
    const run = await finishedRun({ prompt: "hello", agent: "codex" });
    const { text } = (await script({ text: "**Done**", runId: run.id })).body;
    expect(text).toContain("<reply> Done </reply>");
  });

  test("leaves a short plain reply as it is", async () => {
    expect((await script({ text: "The build passes." })).body).toEqual({ text: "The build passes." });
  });

  test("says so when there is no script", async () => {
    expect((await script({ text: "**mute**" })).status).toBe(503);
    expect((await script({ text: "**Done**", runId: "run_missing" })).status).toBe(404);
    expect((await script({ text: " " })).status).toBe(400);
  });
});
