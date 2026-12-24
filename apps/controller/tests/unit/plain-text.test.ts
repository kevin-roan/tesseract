import { describe, expect, test } from "bun:test";
import { snippet } from "../../src/services/inbox";
import { pushText } from "../../src/services/push";

describe("notification text", () => {
  test("drops markdown syntax", () => {
    const markdown = "## Done\n\n**Fixed** the [push](https://example.com) bug in `push.ts`.\n\n- one\n- _two_\n\n> note\n\n```bash\nbun run test\n```\n\n| File | State |\n|---|:---:|\n| a.ts | ok |\n\n---";
    expect(snippet(markdown)).toBe("Done Fixed the push bug in push.ts. one two note bun run test File · State a.ts · ok");
  });

  test("keeps identifiers, globs and arithmetic", () => {
    const text = "snake_case_name, `**/*.ts`, src/*.js and 2 * 3 * 4";
    expect(snippet(text)).toBe("snake_case_name, **/*.ts, src/*.js and 2 * 3 * 4");
  });

  test("drops markers left unpaired by an earlier cut", () => {
    expect(snippet("**Fixed the `push…")).toBe("Fixed the push…");
  });

  test("keeps a push body short", () => {
    const { body } = pushText({ title: "Completed", body: "word ".repeat(100), projectId: null }, "ios");
    expect(body.length).toBeLessThanOrEqual(140);
    expect(body.endsWith("…")).toBe(true);
  });
});
