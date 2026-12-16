export const HOST_WORKSPACE_LABELS = {
  failed: (message: string) => `host workspace: ${message}`,
  notStarted: (url: string, log: string) => `The host workspace did not answer at ${url}; see ${log}`,
  alreadyRunning: (url: string) => `The host workspace is running but did not answer at ${url}`,
  removed: (id: string) => `${id} was removed from Tesseract; add its folder again to use it here`,
  badPairing: "The host workspace printed a pairing link without a token",
} as const;
