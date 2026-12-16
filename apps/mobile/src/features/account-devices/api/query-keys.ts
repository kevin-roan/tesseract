export const computerKeys = {
  all: ["computers"] as const,
  tailnet: (ownerId: string, peers: string) => [...computerKeys.all, "tailnet", ownerId, peers] as const,
};
