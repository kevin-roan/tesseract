export const DIFF_COPY = {
  title: "Changes",
  loading: "Reading changes",
  failed: "Could not read the changes",
  notGit: "This project is not a git repository, so there is no diff to show.",
  tryAgain: "Try again",
  emptyTitle: "No changes",
  emptyMessage: "Nothing differs from the last commit.",
  truncated: "The diff is very large and was cut short.",
  button: "View diff",
  summary: (files: number, added: number, removed: number) => `${files} ${files === 1 ? "file" : "files"} · +${added} −${removed}`,
} as const;
