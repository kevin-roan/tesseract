import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { isObject, parseJson } from "./json";

export type SecretValues = Record<string, string>;

const FILE_MODE = 0o600;
const MIN_REDACTED_CHARS = 4;

/** Secret environment variables by provider id, in a private file and not in the database. */
export class ProviderSecrets {
  private readonly values: Map<string, SecretValues>;

  constructor(private readonly file: string) {
    this.values = this.read();
  }

  private read(): Map<string, SecretValues> {
    let saved: unknown;
    try {
      saved = parseJson(readFileSync(this.file, "utf8"));
    } catch {
      return new Map();
    }
    if (!isObject(saved)) return new Map();
    return new Map(
      Object.entries(saved).map(([id, values]) => [
        id,
        Object.fromEntries(Object.entries(isObject(values) ? values : {}).filter((entry): entry is [string, string] => typeof entry[1] === "string")),
      ]),
    );
  }

  get(id: string): SecretValues {
    return this.values.get(id) ?? {};
  }

  set(id: string, values: SecretValues): void {
    if (Object.keys(values).length === 0 && !this.values.has(id)) return;
    const next = new Map(this.values);
    if (Object.keys(values).length === 0) next.delete(id);
    else next.set(id, values);
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const temp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(temp, `${JSON.stringify(Object.fromEntries(next))}\n`, { mode: FILE_MODE });
    chmodSync(temp, FILE_MODE);
    renameSync(temp, this.file);
    if (next.has(id)) this.values.set(id, values);
    else this.values.delete(id);
  }

  redact(id: string, text: string): string {
    return Object.values(this.get(id))
      .filter((value) => value.length >= MIN_REDACTED_CHARS)
      .sort((a, b) => b.length - a.length)
      .reduce((redacted, value) => redacted.replaceAll(value, "***"), text);
  }
}
