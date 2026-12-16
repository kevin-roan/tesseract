import { useEffect, useRef } from "react";
import { useApiClient } from "../../../app/data";
import { useNavigateTo } from "../../../app/navigation";
import { bytesToBase64 } from "../../../lib/base64";
import { showToast } from "../../../components/Toast";
import { VOICE } from "../constants";
import { voiceFileName } from "../levels";
import { baseMimeType } from "../levels";
import { setVoiceBackend } from "../session";
import { useVoiceHotkey } from "./use-voice-hotkey";

/** Connects the voice session to the active Tesseract and installs the Alt+Space hotkey. Mount once, in the shell. */
export function useVoiceHost(): void {
  const client = useApiClient();
  const navigateTo = useNavigateTo();
  const latest = useRef({ client, navigateTo });
  latest.current = { client, navigateTo };

  useEffect(
    () =>
      setVoiceBackend({
        upload: async (clip) => {
          const api = latest.current.client;
          if (!api) throw new Error("Not connected");
          const data = bytesToBase64(new Uint8Array(await clip.blob.arrayBuffer()));
          const upload = await api.createUpload(
            { name: voiceFileName(clip.mimeType), mimeType: baseMimeType(clip.mimeType), data },
            { timeoutMs: VOICE.uploadTimeoutMs },
          );
          return upload.id;
        },
        transcribe: async (uploadId) => {
          const api = latest.current.client;
          if (!api) throw new Error("Not connected");
          return api.transcribe({ uploadId, provider: VOICE.provider }, { timeoutMs: VOICE.transcribeTimeoutMs });
        },
        openComposer: () => latest.current.navigateTo("agents", { new: true }),
        deliver: (text) => latest.current.navigateTo("agents", { new: true, prompt: text }),
        notify: (message) => showToast(message),
      }),
    [],
  );

  useVoiceHotkey();
}
