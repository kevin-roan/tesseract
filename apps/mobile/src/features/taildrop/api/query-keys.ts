export const taildropKeys = {
  all: ["taildrop"] as const,
  waiting: () => [...taildropKeys.all, "waiting"] as const,
  saved: () => [...taildropKeys.all, "saved"] as const,
};
