import { existsSync, rmSync } from "node:fs";
import { mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { SynthesizeSpeech, TtsStatus } from "@tesseract/protocol";
import { conflict, errorMessage, notFound, unavailable } from "../core/errors";
import { run } from "../core/exec";
import type { Logger } from "../core/logger";
import type { Config } from "../config";
import { TTS_CATALOG, type TtsCatalog, type TtsCatalogVoice, type TtsFile } from "./tts-catalog";

export type TtsOptions = {
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  catalog?: TtsCatalog;
  platform?: NodeJS.Platform;
  arch?: string;
  timeoutMs?: number;
};

type Install = { received: number; total: number; error: string | null; done: Promise<void> | null };

export const TTS_UNSUPPORTED_MESSAGE = "Piper voices need a Linux computer (x64 or arm64)";
const SYNTHESIS_TIMEOUT_MS = 60_000;
const MAX_PARALLEL_SYNTHESES = 2;

/** English text-to-speech with Piper. The engine and each voice are downloaded when first asked for. */
export class TtsService {
  private readonly dir: string;
  private readonly catalog: TtsCatalog;
  private readonly installs = new Map<string, Install>();
  private engineInstall: Promise<void> | null = null;
  private running = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(
    config: Config,
    private readonly logger: Logger,
    private readonly options: TtsOptions = {},
  ) {
    this.dir = join(config.dataDir, "piper");
    this.catalog = options.catalog ?? TTS_CATALOG;
  }

  status(): TtsStatus {
    const engine = existsSync(this.binary());
    return {
      supported: this.engineFile() !== null,
      voices: this.catalog.voices.map(({ id, name, accent, quality, model }) => {
        const install = this.installs.get(id);
        const installing = Boolean(install?.done);
        return {
          id,
          name,
          accent,
          quality,
          sizeBytes: model.bytes,
          installed: !installing && engine && existsSync(this.modelPath(id)) && existsSync(`${this.modelPath(id)}.json`),
          installing,
          progress: installing && install ? Math.min(1, install.received / install.total) : 0,
          error: install?.error ?? null,
        };
      }),
    };
  }

  install(id: string): TtsStatus {
    const voice = this.voice(id);
    const engine = this.engineFile();
    if (!engine) throw unavailable(TTS_UNSUPPORTED_MESSAGE);
    if (!this.installs.get(id)?.done) {
      const needsEngine = !existsSync(this.binary());
      const install: Install = { received: 0, total: voice.model.bytes + voice.config.bytes + (needsEngine ? engine.bytes : 0), error: null, done: null };
      this.installs.set(id, install);
      install.done = this.fetchVoice(voice, engine, install)
        .catch((error) => {
          install.error = errorMessage(error);
          this.logger.warn("tts voice install failed", { voice: id, reason: install.error });
        })
        .finally(() => {
          install.done = null;
        });
    }
    return this.status();
  }

  /** Deletes a downloaded voice, and the engine once no voice needs it. */
  remove(id: string): TtsStatus {
    const { name } = this.voice(id);
    if (this.installs.get(id)?.done) throw conflict(`${name} is still downloading`);
    this.installs.delete(id);
    rmSync(this.modelPath(id), { force: true });
    rmSync(`${this.modelPath(id)}.json`, { force: true });
    const needed = this.catalog.voices.some((voice) => this.installs.get(voice.id)?.done || existsSync(this.modelPath(voice.id)));
    if (!needed) rmSync(join(this.dir, "engine"), { recursive: true, force: true });
    this.logger.info("tts voice deleted", { voice: id });
    return this.status();
  }

  /** Waits for the running installs. */
  async settled(): Promise<void> {
    await Promise.all([...this.installs.values()].map((install) => install.done));
  }

  async synthesize({ voice: id, text, rate = 1 }: SynthesizeSpeech): Promise<Uint8Array<ArrayBuffer>> {
    this.voice(id);
    if (!this.status().voices.find((voice) => voice.id === id)?.installed) throw conflict(`The voice ${id} is not downloaded yet`);
    return this.limited(async () => {
      const dir = await mkdtemp(join(tmpdir(), "tesseract-tts-"));
      try {
        const out = join(dir, "speech.wav");
        const result = await run(
          [this.binary(), "--model", this.modelPath(id), "--output_file", out, "--length_scale", (1 / rate).toFixed(3), "--quiet"],
          // One line is one utterance, so a multi-line text would leave only its last line in the file.
          { stdin: `${text.replace(/\s+/g, " ")}\n`, timeoutMs: this.options.timeoutMs ?? SYNTHESIS_TIMEOUT_MS },
        );
        if (!result.ok || !existsSync(out)) {
          const reason = result.timedOut ? "timed out" : (result.error ?? (result.stderr.trim().slice(-300) || `exit code ${result.code}`));
          throw unavailable(`Piper failed: ${reason}`);
        }
        return new Uint8Array(await Bun.file(out).arrayBuffer());
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    });
  }

  private voice(id: string): TtsCatalogVoice {
    const voice = this.catalog.voices.find((entry) => entry.id === id);
    if (!voice) throw notFound(`Unknown voice ${id}`);
    return voice;
  }

  private engineFile(): TtsFile | null {
    if ((this.options.platform ?? process.platform) !== "linux") return null;
    return this.catalog.engines[this.options.arch ?? process.arch] ?? null;
  }

  private binary(): string {
    return join(this.dir, "engine", "piper", "piper");
  }

  private modelPath(id: string): string {
    return join(this.dir, "voices", `${id}.onnx`);
  }

  private async fetchVoice(voice: TtsCatalogVoice, engine: TtsFile, install: Install): Promise<void> {
    if (!existsSync(this.binary())) {
      this.engineInstall ??= this.fetchEngine(engine, install).finally(() => {
        this.engineInstall = null;
      });
      await this.engineInstall;
    }
    await this.download(voice.config, `${this.modelPath(voice.id)}.json`, install);
    await this.download(voice.model, this.modelPath(voice.id), install);
    this.logger.info("tts voice installed", { voice: voice.id });
  }

  private async fetchEngine(file: TtsFile, install: Install): Promise<void> {
    const staging = join(this.dir, "engine.partial");
    const archive = join(this.dir, "engine.tar.gz");
    try {
      await this.download(file, archive, install);
      await rm(staging, { recursive: true, force: true });
      await mkdir(staging, { recursive: true });
      const extracted = await run(["tar", "-xzf", archive, "-C", staging], { timeoutMs: SYNTHESIS_TIMEOUT_MS });
      if (!extracted.ok) throw new Error(`Could not unpack Piper: ${extracted.error ?? extracted.stderr.trim()}`);
      await rm(join(this.dir, "engine"), { recursive: true, force: true });
      await rename(staging, join(this.dir, "engine"));
    } finally {
      await rm(archive, { force: true });
      await rm(staging, { recursive: true, force: true });
    }
  }

  /** Written beside the target and renamed only once the checksum matches. */
  private async download(file: TtsFile, target: string, install: Install): Promise<void> {
    await mkdir(dirname(target), { recursive: true });
    const partial = `${target}.download`;
    const fetchImpl = this.options.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init));
    const response = await fetchImpl(file.url);
    if (!response.ok || !response.body) throw new Error(`Download failed (HTTP ${response.status})`);
    const hash = new Bun.CryptoHasher("sha256");
    const writer = Bun.file(partial).writer();
    try {
      let written = 0;
      for await (const chunk of response.body) {
        written += chunk.byteLength;
        if (written > file.bytes) throw new Error("The download is larger than expected");
        hash.update(chunk);
        writer.write(chunk);
        await writer.flush();
        install.received += chunk.byteLength;
      }
      await writer.end();
      if (hash.digest("hex") !== file.sha256) throw new Error("The download's checksum does not match");
      await rename(partial, target);
    } finally {
      await Promise.resolve(writer.end()).catch(() => undefined);
      await rm(partial, { force: true });
    }
  }

  private async limited<T>(task: () => Promise<T>): Promise<T> {
    while (this.running >= MAX_PARALLEL_SYNTHESES) await new Promise<void>((resolve) => this.waiting.push(resolve));
    this.running += 1;
    try {
      return await task();
    } finally {
      this.running -= 1;
      this.waiting.shift()?.();
    }
  }
}
