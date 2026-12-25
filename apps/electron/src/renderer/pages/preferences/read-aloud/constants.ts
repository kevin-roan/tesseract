import { SPEECH_SAMPLE_ID } from "../../../features/speech/constants";

export const SAMPLE_IDS: readonly string[] = [SPEECH_SAMPLE_ID];
export const PIPER_POLL_MS = 1000;
export const piperQueryKey = (baseUrl: string | null) => ["speech", "piper", baseUrl] as const;
