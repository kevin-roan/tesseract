export type ConnectionProblem = "offline" | "reconnecting";

/** What the island shows: a problem, or the short green "connected" beat before it hides. */
export type ConnectionPhase = ConnectionProblem | "connected";

/** Where the hardware Dynamic Island sits, in points from the top of the screen. */
export type IslandFrame = { top: number; width: number; height: number };
