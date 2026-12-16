import { VOICE } from "./constants";
import { levelFromRms, pickMimeType, rmsOf } from "./levels";

export interface RecordedClip {
  blob: Blob;
  mimeType: string;
  durationMs: number;
}

export interface Recording {
  stop(): Promise<RecordedClip>;
  cancel(): void;
}

export type LevelListener = (level: number, elapsedMs: number) => void;

/** Records the default microphone with MediaRecorder and reports its loudness every poll. */
export async function startRecording(onLevel: LevelListener): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const mimeType = pickMimeType((type) => MediaRecorder.isTypeSupported(type));
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch (cause) {
    stream.getTracks().forEach((track) => track.stop());
    throw cause;
  }
  const chunks: Blob[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  });

  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const samples = new Uint8Array(analyser.fftSize);
  const startedAt = performance.now();
  const timer = window.setInterval(() => {
    analyser.getByteTimeDomainData(samples);
    onLevel(levelFromRms(rmsOf(samples)), performance.now() - startedAt);
  }, VOICE.pollMs);

  const release = () => {
    window.clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
    void context.close().catch(() => undefined);
  };

  recorder.start(250);

  return {
    stop: () =>
      new Promise<RecordedClip>((resolve, reject) => {
        const durationMs = performance.now() - startedAt;
        recorder.addEventListener(
          "stop",
          () => {
            release();
            const type = recorder.mimeType || mimeType || "audio/webm";
            resolve({ blob: new Blob(chunks, { type }), mimeType: type, durationMs });
          },
          { once: true },
        );
        recorder.addEventListener("error", () => {
          release();
          reject(new Error("Recording failed"));
        }, { once: true });
        if (recorder.state === "inactive") recorder.dispatchEvent(new Event("stop"));
        else recorder.stop();
      }),
    cancel: () => {
      if (recorder.state !== "inactive") recorder.stop();
      release();
    },
  };
}
