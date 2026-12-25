export const SPEECH_EVENTS = {
  started: "Exponent.speakingStarted",
  boundary: "Exponent.speakingWillSayNextString",
  done: "Exponent.speakingDone",
  stopped: "Exponent.speakingStopped",
  error: "Exponent.speakingError",
} as const;

/** Sentences handed to the system at once, counting the one being read. */
export const SPEECH_LOOKAHEAD = 3;
export const SPEECH_START_TIMEOUT_MS = 8000;
export const SPEECH_SETTINGS_DEBOUNCE_MS = 250;
export const VOICES_TIMEOUT_MS = 8000;
export const PIPER_STATUS_TTL_MS = 15_000;
export const PIPER_STATUS_TIMEOUT_MS = 3000;
export const PIPER_SYNTHESIS_TIMEOUT_MS = 20_000;
/** Longer than the computer gives its model. */
export const SPEECH_SCRIPT_TIMEOUT_MS = 35_000;
/** Longer than the request's own timeout, which reports the better error. */
export const PIPER_START_TIMEOUT_MS = 25_000;
export const PIPER_POLL_MS = 1000;

/** iOS speeds up much faster than its rate suggests once above normal. */
export const IOS_FAST_RATE_FACTOR = 0.3;

export const SPEECH_ERRORS = {
  unavailable: "Reading aloud needs a newer version of the app.",
  empty: "There is nothing to read in this message.",
  failed: "This message couldn't be read aloud.",
  timeout: "The device's speech engine didn't respond.",
} as const;

export const SPOKEN = {
  codeBlock: "Code block",
  image: "image",
  link: "link",
  taskDone: "Done: ",
  taskOpen: "To do: ",
} as const;

/** Android accepts 4000 characters; shorter ones keep skipping and progress useful. */
export const MAX_CHUNK_LENGTH = 400;
export const MIN_CLAUSE_LENGTH = 160;
/** The markdown parser slows down sharply on longer paragraphs. */
export const MAX_PARAGRAPH_LENGTH = 4000;
export const MAX_ABBREVIATION_LENGTH = 16;

export const ABBREVIATIONS = new Set(["e.g", "i.e", "mr", "mrs", "ms", "dr", "prof", "vs", "cf", "fig", "approx"]);
/** These also end sentences, so they do when a capital follows. */
export const TRAILING_ABBREVIATIONS = new Set(["etc", "no", "inc", "ltd", "co", "corp", "jr", "sr", "st", "al", "a.m", "p.m", "vol", "ver", "min", "max"]);

export const HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ensp: " ",
  emsp: " ",
  thinsp: " ",
  shy: "",
  copy: "©",
  reg: "®",
  trade: "™",
  deg: "°",
  plusmn: "±",
  times: "×",
  divide: "÷",
  frac12: "½",
  frac14: "¼",
  micro: "µ",
  euro: "€",
  pound: "£",
  yen: "¥",
  cent: "¢",
  sect: "§",
  para: "¶",
  middot: "·",
  bull: "•",
  hellip: "…",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  larr: "←",
  rarr: "→",
  uarr: "↑",
  darr: "↓",
  harr: "↔",
  rArr: "⇒",
  le: "≤",
  ge: "≥",
  ne: "≠",
  asymp: "≈",
  infin: "∞",
  check: "✓",
};
