export const FORKED_FROM_LABELS = {
  prefix: "forked from",
  unknown: "another chat",
  full: (title: string) => `Forked from “${title}”`,
  fullUnknown: "Forked from another chat",
} as const;
