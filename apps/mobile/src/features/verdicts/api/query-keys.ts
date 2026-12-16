export const verdictKeys = {
  list: (sandboxId: string) => ["sandbox", sandboxId, "verdicts", "list"] as const,
  detail: (sandboxId: string, verdictId: string) => ["sandbox", sandboxId, "verdicts", "detail", verdictId] as const,
};
