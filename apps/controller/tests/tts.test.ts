import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ErrorBodySchema, TtsStatusSchema, type TtsStatus } from "@tesseract/protocol";
import type { TtsCatalog, TtsFile } from "../src/services/tts-catalog";
import { makeTempDir, removeTempDirs, startTestController, waitFor, type TestController } from "./helpers";

/** Writes its flags and stdin into the output file, so the test can read what Piper was asked. */
const FAKE_PIPER = `#!/bin/sh
printf '%s|' "$@" > "$4"
cat >> "$4"
`;

describe("text-to-speech over HTTP", () => {
  const files = new Map<string, Uint8Array>();
  let t: TestController;
  let catalog: TtsCatalog;

  const file = (url: string, data: Uint8Array): TtsFile => {
    files.set(url, data);
    return { url, sha256: new Bun.CryptoHasher("sha256").update(data).digest("hex"), bytes: data.byteLength };
  };
  const voice = (id: string) => ({
    id,
    name: id,
    accent: "US" as const,
    quality: "medium" as const,
    model: file(`https://voices/${id}.onnx`, new TextEncoder().encode("model")),
    config: file(`https://voices/${id}.onnx.json`, new TextEncoder().encode("{}")),
  });
  const status = async () => TtsStatusSchema.parse((await t.json("GET", "/v1/tts")).body);
  const install = (id: string) => t.json<TtsStatus>("POST", `/v1/tts/voices/${id}/install`);
  const finished = async (id: string) => {
    await waitFor(async () => !(await status()).voices.find((entry) => entry.id === id)?.installing);
    return (await status()).voices.find((entry) => entry.id === id)!;
  };
  const speak = (body: unknown) => t.request("POST", "/v1/tts/speech", body);

  beforeAll(async () => {
    const source = makeTempDir("tts-engine");
    mkdirSync(join(source, "piper"));
    writeFileSync(join(source, "piper", "piper"), FAKE_PIPER);
    chmodSync(join(source, "piper", "piper"), 0o755);
    const archive = join(source, "piper.tar.gz");
    Bun.spawnSync(["tar", "-czf", archive, "-C", source, "piper"]);
    const engine = file("https://engine/piper.tar.gz", new Uint8Array(await Bun.file(archive).arrayBuffer()));
    catalog = { engines: { x64: engine }, voices: [voice("en_US-good"), voice("en_US-tampered")] };
    catalog.voices[1]!.model = { ...catalog.voices[1]!.model, sha256: "0".repeat(64) };
    t = await startTestController({
      controller: { tts: { catalog, platform: "linux", arch: "x64", fetch: async (url) => new Response(files.get(url)) } },
    });
  });

  afterAll(async () => {
    await t.stop();
    removeTempDirs();
  });

  test("lists the voices before anything is downloaded", async () => {
    const { supported, voices } = await status();
    expect(supported).toBe(true);
    expect(voices.map(({ id, installed }) => [id, installed])).toEqual([["en_US-good", false], ["en_US-tampered", false]]);
    expect((await speak({ voice: "en_US-good", text: "Hello" })).status).toBe(409);
  });

  test("downloads the engine with the first voice and speaks with it", async () => {
    expect((await install("en_US-good")).status).toBe(202);
    expect(await finished("en_US-good")).toMatchObject({ installed: true, error: null });
    const response = await speak({ voice: "en_US-good", text: "Two\nlines", rate: 2 });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/wav");
    const spoken = await response.text();
    expect(spoken).toContain("--length_scale|0.500|");
    expect(spoken).toEndWith("Two lines\n");
  });

  test("keeps nothing from a download whose checksum is wrong", async () => {
    await install("en_US-tampered");
    const voice = await finished("en_US-tampered");
    expect(voice.installed).toBe(false);
    expect(voice.error).toContain("checksum");
  });

  test("deletes a voice, and the engine with the last one", async () => {
    const deleted = await t.json<TtsStatus>("DELETE", "/v1/tts/voices/en_US-good");
    expect(deleted.status).toBe(200);
    expect(deleted.body.voices[0]).toMatchObject({ installed: false, error: null });
    expect(existsSync(join(t.controller.services.config.dataDir, "piper", "engine"))).toBe(false);
    expect((await speak({ voice: "en_US-good", text: "Hello" })).status).toBe(409);
    expect((await t.json("DELETE", "/v1/tts/voices/unknown")).status).toBe(404);
    await install("en_US-good");
    expect(await finished("en_US-good")).toMatchObject({ installed: true });
  });

  test("rejects unknown voices and empty text", async () => {
    expect(ErrorBodySchema.parse((await install("../../etc")).body).error.code).toBe("not_found");
    expect((await speak({ voice: "en_US-good", text: "  " })).status).toBe(400);
  });
});
