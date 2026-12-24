import { parseBlocks, parseInline, type Block, type InlineNode, type ListItem } from "../../components/MarkdownView";
import { MAX_SPOKEN_LENGTH } from "./constants";
import { SPOKEN } from "./labels";

const URL_LABEL = /^(?:[a-z][a-z\d+.-]*:\/\/|www\.|mailto:)\S+$/i;
const ENDS_WITH_PAUSE = /[.!?…:;,。！？]["'”’)\]]*$/;
const HAS_WORDS = /[\p{L}\p{N}]/u;
const CLAUSE_BREAKS = [", ", "; ", ": ", " "] as const;

const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });

function spokenNodes(nodes: readonly InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case "text":
        case "code":
          return node.text;
        case "link":
          return URL_LABEL.test(node.label) ? SPOKEN.link : spokenNodes(parseInline(node.label));
        default:
          return spokenNodes(node.children);
      }
    })
    .join("");
}

const spokenText = (text: string) => spokenNodes(parseInline(text)).replace(/\s+/g, " ").trim();

function spokenItem({ text, marker, checked }: ListItem): string {
  const number = /^\d+/.exec(marker)?.[0];
  const task = checked === null ? "" : checked ? SPOKEN.done : SPOKEN.todo;
  return `${number ? `${number}, ` : ""}${task}${spokenText(text)}`;
}

function spokenBlock(block: Block): string[] {
  switch (block.kind) {
    case "rule":
      return [];
    case "code":
      return [SPOKEN.codeBlock(block.language)];
    case "media":
      return [block.alt || SPOKEN.image];
    case "quote":
      return parseBlocks(block.text).flatMap(spokenBlock);
    case "list":
      return block.items.map(spokenItem);
    case "table":
      return block.rows.map((row) => row.map(spokenText).filter(Boolean).join(", "));
    default:
      return [spokenText(block.text)];
  }
}

function splitLong(text: string): string[] {
  const pieces: string[] = [];
  let rest = text;
  while (rest.length > MAX_SPOKEN_LENGTH) {
    const head = rest.slice(0, MAX_SPOKEN_LENGTH);
    const found = CLAUSE_BREAKS.map((mark) => head.lastIndexOf(mark) + mark.length).find((at) => at > MAX_SPOKEN_LENGTH / 3);
    const cut = found ?? MAX_SPOKEN_LENGTH;
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...pieces, rest];
}

const withPause = (text: string) => (ENDS_WITH_PAUSE.test(text) ? text : `${text}.`);

/** What to say for a markdown reply, sentence by sentence. */
export function toSentences(markdown: string): string[] {
  return parseBlocks(markdown)
    .flatMap(spokenBlock)
    .filter((text) => HAS_WORDS.test(text))
    .flatMap((text) => [...segmenter.segment(withPause(text))].flatMap(({ segment }) => splitLong(segment)))
    .map((text) => text.trim())
    .filter((text) => HAS_WORDS.test(text));
}
