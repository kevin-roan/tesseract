import { REDACTED } from "@tesseract/protocol";

/** Shorter values would also match ordinary text. */
const MIN_TEXT_SECRET = 4;
/** In a JSON line a short value could also match its keys and break it. */
const MIN_JSON_SECRET = 8;

export type Redactor = {
  text(value: string): string;
  /** For a line of JSON, where a secret appears escaped. */
  json(line: string): string;
};

function replacer(values: readonly string[]): (text: string) => string {
  const longestFirst = [...new Set(values)].sort((a, b) => b.length - a.length);
  return (text) => longestFirst.reduce((current, value) => current.replaceAll(value, REDACTED), text);
}

/** Takes secret values out of what an agent prints. */
export function createRedactor(secrets: readonly string[]): Redactor {
  const trimmed = secrets.map((secret) => secret.trim());
  const escaped = (value: string) => JSON.stringify(value).slice(1, -1);
  return {
    text: replacer(trimmed.filter((value) => value.length >= MIN_TEXT_SECRET)),
    json: replacer(trimmed.filter((value) => value.length >= MIN_JSON_SECRET).flatMap((value) => [value, escaped(value)])),
  };
}
