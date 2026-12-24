import { currentPlatform } from "../../../app/runtime";
import type { SpeechEngine } from "../types";
import { systemEngine } from "./system";
import { webEngine } from "./web";

export const speechApi: { engine: SpeechEngine } = { engine: currentPlatform() === "linux" ? systemEngine : webEngine };
