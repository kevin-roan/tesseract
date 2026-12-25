export const brainKeys = {
  list: (sandboxId: string) => ["sandbox", sandboxId, "brain", "list"] as const,
  detail: (sandboxId: string, contextId: string) => ["sandbox", sandboxId, "brain", "detail", contextId] as const,
};
