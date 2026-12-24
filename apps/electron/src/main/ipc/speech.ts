import { app } from "electron";
import { createSynthesizer } from "../../core/speech";
import { IpcError } from "../../shared/ipc-types";
import { SPEECH_MAX_TEXT } from "../../shared/speech";
import { IPC_LABELS } from "../labels";
import { defineService } from "./_framework/define";

const synthesizer = createSynthesizer(() => app.getLocale());

export default defineService("speech", {
  voices: () => synthesizer.voices(),
  synthesize: (_context, request) => {
    if (typeof request?.text !== "string" || !request.text.trim() || request.text.length > SPEECH_MAX_TEXT || typeof request.voiceId !== "string")
      throw new IpcError("invalid_argument", IPC_LABELS.invalidSpeech);
    return synthesizer.synthesize(request);
  },
});
