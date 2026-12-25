import { currentPlatform } from "../../../app/runtime";
import { connectedClient } from "../client";
import type { SpeechEngine } from "../types";
import { createReadAloudEngine } from "./read-aloud";
import { systemEngine } from "./system";
import { webEngine } from "./web";

export const speechApi: { engine: SpeechEngine } = {
  engine: createReadAloudEngine(currentPlatform() === "linux" ? systemEngine : webEngine, connectedClient),
};
