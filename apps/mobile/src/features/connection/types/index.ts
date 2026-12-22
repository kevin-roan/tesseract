export type ConnectionProblem = "offline" | "reconnecting";

/** What the banner shows: a problem, or the short green "connected" beat before it hides. */
export type ConnectionPhase = ConnectionProblem | "connected";
