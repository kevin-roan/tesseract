import { MAX_CHUNK_LENGTH } from "@/features/speech/utils/engine-constants";
import { toSpeechVoices } from "@/features/speech/utils/native-voices";
import { splitSentences } from "@/features/speech/utils/sentences";
import { toSpeechChunks } from "@/features/speech/utils/speakable";

describe("toSpeechChunks", () => {
  it("reads headings, paragraphs and lists as separate sentences", () => {
    expect(toSpeechChunks("# Summary\nIt **works** now. _Really_ ~~not~~!\n\n- First item\n- Second\n  - Nested\n\n3. Three\n4. Four")).toEqual([
      "Summary.",
      "It works now.",
      "Really not!",
      "First item.",
      "Second.",
      "Nested.",
      "3. Three.",
      "4. Four.",
    ]);
  });

  it("reads every table cell and quote", () => {
    expect(toSpeechChunks("| Name | Age |\n|---|---|\n| **Ann** | 3.5 |\n\n> Quoted\n> text")).toEqual(["Name.", "Age.", "Ann.", "3.5.", "Quoted text."]);
  });

  it("tells finished tasks from open ones", () => {
    expect(toSpeechChunks("- [x] Build\n- [ ] Ship")).toEqual(["Done: Build.", "To do: Ship."]);
  });

  it("announces code blocks and reads inline code", () => {
    expect(toSpeechChunks("Run `bun test`:\n\n```typescript\nconst a = { b: 1 };\n```\n\n```\nx\n```\n\nDone")).toEqual([
      "Run bun test:",
      "Code block, typescript.",
      "Code block.",
      "Done.",
    ]);
  });

  it("reads link labels, never addresses, tags or comments", () => {
    const text = toSpeechChunks(
      "See [the docs](https://a.dev/x?y=1), https://b.dev/z. And <b>bold</b> ![a cat](c.png) ![](d.png)<!-- hidden -->\n\n<details><summary>More</summary>\nInside\n</details>",
    ).join(" ");
    expect(text).toBe("See the docs, link. And bold a cat image. More. Inside.");
  });

  it("decodes entities outside code", () => {
    expect(toSpeechChunks("Q&amp;A &lt;ok&gt; &#8217;&#x41; &unknown; `&amp;`")).toEqual(["Q&A <ok> ’A &unknown; &amp;"]);
  });

  it("keeps line breaks apart and drops separators", () => {
    expect(toSpeechChunks("One  \nTwo<br>Three\n\n---\n\n***")).toEqual(["One.", "Two.", "Three."]);
    expect(toSpeechChunks(" \n\n")).toEqual([]);
  });

  it("still reads text the parser gives up on", () => {
    expect(toSpeechChunks(`${">".repeat(20000)} deep`).join(" ")).toContain("deep");
  });

  it("drops nothing from long messages", () => {
    const sentences = Array.from({ length: 1000 }, (_, index) => `Sentence ${index} has \`code\` and **bold** words.`);
    const spoken = sentences.map((sentence) => sentence.replace(/[`*]/g, ""));
    expect(toSpeechChunks(sentences.join(" "))).toEqual(spoken);
    expect(toSpeechChunks(sentences.join("\n"))).toEqual(spoken);
    const table = `| A | B |\n|---|---|\n${sentences.map((sentence) => `| ${sentence} | x |`).join("\n")}`;
    expect(toSpeechChunks(table)).toEqual(["A.", "B.", ...spoken.flatMap((sentence) => [sentence, "x."])]);
  });

  it.each([
    ["paragraphs", "Hello **world**, see `foo.ts` and https://a.dev/b. It is v1.2.3, e.g. fine!\n\n"],
    ["one paragraph", "Hello **world** and `code` here, etc. and more. "],
    ["one paragraph of many lines", "Hello **world** and `code` here.\n"],
    ["no punctuation", "word "],
    ["no spaces", "x"],
    ["open tags", "<a "],
    ["dots", ". "],
  ])("converts a very long message quickly: %s", (_, part) => {
    const markdown = part.repeat(Math.ceil(200_000 / part.length));
    const start = performance.now();
    const chunks = toSpeechChunks(markdown);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(chunks.every((chunk) => chunk.length <= MAX_CHUNK_LENGTH)).toBe(true);
  });
});

describe("splitSentences", () => {
  it("doesn't break inside abbreviations, numbers, versions or file names", () => {
    const whole = [
      "Use a flag, e.g. verbose, i.e. the long one.",
      "It costs 3.50 in v1.2.3 of foo.ts today.",
      "Ask Dr. Smith and J. Doe about No. 5.",
      "Wait... what is this?",
      "Logs, traces, etc. are kept.",
    ];
    whole.forEach((sentence) => expect(splitSentences(sentence)).toEqual([sentence]));
  });

  it("breaks after quotes, repeated marks and closing abbreviations", () => {
    expect(splitSentences('He said "go." Then (it ended.) Really?! Yes, etc. Next')).toEqual(['He said "go."', "Then (it ended.)", "Really?!", "Yes, etc.", "Next"]);
  });

  it("breaks full-width punctuation without spaces", () => {
    expect(splitSentences("你好。今天好吗？很好！完")).toEqual(["你好。", "今天好吗？", "很好！", "完"]);
  });

  it("splits long sentences at commas, then spaces, keeping every word", () => {
    const clause = "some words that go on for a while";
    const byComma = Array(30).fill(clause).join(", ");
    const pieces = splitSentences(byComma);
    expect(pieces.slice(0, -1).every((piece) => piece.endsWith(","))).toBe(true);
    expect(pieces.join(" ")).toBe(byComma);

    const bySpace = "word ".repeat(300).trim();
    expect(splitSentences(bySpace).join(" ")).toBe(bySpace);
  });

  it("never cuts a surrogate pair", () => {
    const emoji = `a${"😀".repeat(MAX_CHUNK_LENGTH)}`;
    const pieces = splitSentences(emoji);
    expect(pieces.join("")).toBe(emoji);
    expect(pieces.every((piece) => piece.length <= MAX_CHUNK_LENGTH && !/^[\udc00-\udfff]|[\ud800-\udbff]$/.test(piece))).toBe(true);
  });
});

describe("toSpeechVoices", () => {
  const voice = (identifier: string, language: string, quality = "Default", name = identifier) => ({ identifier, language, quality, name });

  it("names Android voices and tells them apart", () => {
    const names = toSpeechVoices(
      [voice("en-us-x-iob-local", "en-US"), voice("en-us-x-iob-network", "en-US"), voice("en-US-language", "en-US"), voice("en-US-SMTf00", "en-US")],
      "en-US",
    ).map(({ name }) => name);
    expect(names.sort()).toEqual(["Standard voice", "Voice IOB", "Voice IOB (online)", "Voice SMTf00"]);
  });

  it("puts the device's language first, better voices leading, without duplicates", () => {
    const voices = toSpeechVoices(
      [
        voice("de", "de-DE", "Enhanced", "Anna"),
        voice("gb", "en-GB", "Enhanced", "Kate"),
        voice("b", "en-US", "Default", "Bob"),
        voice("a", "en-US", "Default", "Al"),
        voice("a", "en-US", "Default", "Al"),
        voice("com.apple.voice.premium.en-US.Zoe", "en-US", "Default", "Zoe"),
        voice("b2", "en-US", "Default", "Bob"),
      ],
      "en-US",
    );
    expect(voices.map(({ name }) => name)).toEqual(["Zoe", "Al", "Bob", "Bob 2", "Kate", "Anna"]);
    expect(voices[0].enhanced).toBe(true);
  });
});
