import { MarkedLexer, type Token, type Tokens } from "react-native-marked";

import { HTML_ENTITIES, MAX_PARAGRAPH_LENGTH, SPOKEN } from "./engine-constants";
import { splitSentences } from "./sentences";

const ENTITY = /&(?:#(\d{1,7})|#[xX]([\da-fA-F]{1,6})|([a-zA-Z][a-zA-Z\d]{1,31}));/g;
const BARE_URL = /\b(?:https?|ftp|file):\/\/[^\s<>"'`)\]]*[^\s<>"'`)\].,;:!?]/gi;
const URL_LABEL = /^(?:[a-z][a-z\d+.-]*:\/\/|www\.)\S+$/i;
const LOOSE_EMPHASIS = /(^|\s)[*_~]{2,3}|[*_~]{2,3}(?=\s|$)/g;
const TAG = /<\/?([a-zA-Z][\w-]*)[^<>]*>/g;
const BLOCK_TAG = /^(?:address|article|aside|blockquote|br|center|dd|details|div|dl|dt|figcaption|figure|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tbody|td|tfoot|th|thead|tr|ul)$/i;
const ENDS_WITH_PAUSE = /[.!?…:;,。！？｡：；，、؟।]["'”’)\]»」』）】]*$/;
const CODE_LANGUAGE = /^[\w+#-]+/;

function decodeEntities(text: string): string {
  return text.replace(ENTITY, (entity, decimal?: string, hex?: string, name?: string) => {
    if (name) return HTML_ENTITIES[name] ?? entity;
    const code = decimal ? parseInt(decimal, 10) : parseInt(hex ?? "", 16);
    return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : entity;
  });
}

const flatten = (text: string) => text.replace(/\s+/g, " ");

const spokenText = (text: string) => flatten(decodeEntities(text.replace(BARE_URL, SPOKEN.link)).replace(LOOSE_EMPHASIS, "$1"));

/** Removes what sits between `open` and `close`, both included. */
function dropBetween(text: string, open: RegExp, close: string): string {
  const parts = text.split(open);
  return parts.map((part, index) => (index === 0 ? part : part.slice(part.includes(close) ? part.indexOf(close) + close.length : part.length))).join(" ");
}

function spokenHtml(html: string): string {
  const visible = dropBetween(dropBetween(dropBetween(html, /<!--/, "-->"), /<script\b/i, "</script>"), /<style\b/i, "</style>");
  return spokenText(visible.replace(TAG, (_, name: string) => (BLOCK_TAG.test(name) ? "\u0000" : ""))).replace(/\0/g, "\n");
}

function spokenInline(tokens: Token[]): string {
  return tokens.map((token) => {
    switch (token.type) {
      case "br":
        return "\n";
      case "codespan":
        return flatten(token.text);
      case "escape":
        return token.text;
      case "html":
        return spokenHtml(token.text);
      case "image":
        return spokenText(token.text) || SPOKEN.image;
      case "link":
        return URL_LABEL.test(token.text) ? SPOKEN.link : spokenInline(token.tokens ?? []);
      case "checkbox":
        return "";
      default:
        return "tokens" in token && token.tokens ? spokenInline(token.tokens) : spokenText("text" in token ? token.text : token.raw);
    }
  }).join("");
}

const lines = (text: string) => text.split("\n").filter((line) => line.trim());

function codeBlock({ lang }: Tokens.Code): string {
  const language = lang?.trim().match(CODE_LANGUAGE)?.[0];
  return language ? `${SPOKEN.codeBlock}, ${language}.` : `${SPOKEN.codeBlock}.`;
}

function listItems({ items, ordered, start }: Tokens.List): string[] {
  return items.flatMap((item, index) => {
    const number = ordered ? `${Number(start || 1) + index}. ` : "";
    const task = item.task ? (item.checked ? SPOKEN.taskDone : SPOKEN.taskOpen) : "";
    const [first, ...rest] = spokenBlocks(item.tokens);
    return first === undefined ? [] : [`${number}${task}${first.trimStart()}`, ...rest];
  });
}

function spokenBlocks(tokens: Token[]): string[] {
  return tokens.flatMap((token) => {
    switch (token.type) {
      case "space":
      case "hr":
      case "def":
      case "checkbox":
        return [];
      case "code":
        return [codeBlock(token as Tokens.Code)];
      case "list":
        return listItems(token as Tokens.List);
      case "blockquote":
        return spokenBlocks(token.tokens ?? []);
      case "table": {
        const { header, rows } = token as Tokens.Table;
        return [header, ...rows].flatMap((row) => row.flatMap((cell) => lines(spokenInline(cell.tokens))));
      }
      default:
        return lines(spokenInline([token]));
    }
  });
}

function splitLine(line: string): string[] {
  const parts: string[] = [];
  let start = 0;
  while (line.length - start > MAX_PARAGRAPH_LENGTH) {
    const limit = start + MAX_PARAGRAPH_LENGTH;
    const sentence = line.lastIndexOf(". ", limit) + 1;
    const cut = sentence > start ? sentence : line.indexOf(" ", limit);
    if (cut < 0) break;
    parts.push(line.slice(start, cut));
    start = cut + 1;
  }
  return [...parts, line.slice(start)];
}

/** Breaks up paragraphs too long to parse quickly; tables and indented lines stay whole. */
function limitParagraphs(markdown: string): string {
  if (markdown.length <= MAX_PARAGRAPH_LENGTH) return markdown;
  let length = 0;
  return markdown
    .split("\n")
    .map((line) => {
      length = line.trim() ? length + line.length : 0;
      if (length <= MAX_PARAGRAPH_LENGTH || !/^\S/.test(line) || line.includes("|")) return line;
      const parts = splitLine(line);
      const opening = length > line.length ? "\n" : "";
      length = parts[parts.length - 1].length;
      return opening + parts.join("\n\n");
    })
    .join("\n");
}

function spokenParagraphs(markdown: string): string[] {
  try {
    return spokenBlocks(MarkedLexer(limitParagraphs(markdown)));
  } catch {
    return lines(markdown).map(spokenText);
  }
}

const withPause = (text: string) => (ENDS_WITH_PAUSE.test(text) ? text : `${text}.`);

/** What to say for a message, sentence by sentence. */
export const toSpeechChunks = (markdown: string): string[] =>
  spokenParagraphs(markdown).flatMap((paragraph) => splitSentences(withPause(paragraph.trim())));
