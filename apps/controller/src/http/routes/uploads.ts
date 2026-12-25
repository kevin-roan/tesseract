import type { Hono } from "hono";
import { CreateSpeechScriptSchema, CreateTranscriptionSchema, CreateUploadSchema, routePatterns, SynthesizeSpeechSchema, UpdateSttSchema } from "@tesseract/protocol";
import type { Services } from "../../services";
import { fileResponse } from "../file-response";
import { disableIdleTimeout } from "../idle-timeout";
import { idParam, jsonBody } from "../validation";

export function registerUploadRoutes(app: Hono, services: Services): void {
  const { rest } = routePatterns;
  const { uploads, transcriptions, tts, speechScripts } = services;

  app.post(rest.uploads, async (c) => c.json(await uploads.create(await jsonBody(c, CreateUploadSchema)), 201));

  app.get(rest.uploadContent, (c) => {
    const { upload, path } = uploads.content(idParam(c, "upload"));
    return fileResponse(path, {
      fileName: upload.name,
      contentType: upload.mimeType,
      disposition: upload.kind === "file" ? "attachment" : "inline",
      range: c.req.header("range"),
      headers: { "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" },
    });
  });

  app.post(rest.transcriptions, async (c) => {
    disableIdleTimeout(c);
    return c.json(await transcriptions.transcribe(await jsonBody(c, CreateTranscriptionSchema)));
  });

  app.get(rest.tts, (c) => c.json(tts.status()));

  app.post(rest.ttsVoiceInstall, (c) => c.json(tts.install(c.req.param("id") ?? ""), 202));

  app.delete(rest.ttsVoice, (c) => c.json(tts.remove(c.req.param("id") ?? "")));

  app.post(rest.ttsScript, async (c) => {
    disableIdleTimeout(c);
    return c.json(await speechScripts.create(await jsonBody(c, CreateSpeechScriptSchema)));
  });

  app.post(rest.ttsSpeech, async (c) => {
    disableIdleTimeout(c);
    const wav = await tts.synthesize(await jsonBody(c, SynthesizeSpeechSchema));
    return c.body(wav, 200, { "Content-Type": "audio/wav", "Cache-Control": "no-store" });
  });

  app.get(rest.stt, (c) => c.json(transcriptions.status()));

  app.put(rest.stt, async (c) => c.json(transcriptions.update(await jsonBody(c, UpdateSttSchema))));
}
