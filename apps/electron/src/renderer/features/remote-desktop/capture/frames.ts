import { MAX_CAPTURE_EDGE } from "./constants";

interface TrackProcessor {
  readable: ReadableStream<VideoFrame>;
}

declare const MediaStreamTrackProcessor: { new (init: { track: MediaStreamTrack; maxBufferSize?: number }): TrackProcessor };

/** Chromium's desktop capture constraints, which TypeScript's DOM types do not know. */
function desktopConstraints(captureId: string, maxFps: number): MediaStreamConstraints {
  const mandatory = {
    chromeMediaSource: "desktop",
    chromeMediaSourceId: captureId,
    maxWidth: MAX_CAPTURE_EDGE,
    maxHeight: MAX_CAPTURE_EDGE,
    maxFrameRate: maxFps,
  };
  return { audio: false, video: { mandatory } } as unknown as MediaStreamConstraints;
}

export interface FrameSource {
  /** Calls back with every captured frame (the callee closes it) until the source ends or `stop` is called. */
  read(onFrame: (frame: VideoFrame) => void): Promise<void>;
  stop(): void;
}

export async function openFrames(captureId: string, maxFps: number): Promise<FrameSource> {
  const stream = await navigator.mediaDevices.getUserMedia(desktopConstraints(captureId, maxFps));
  const [track] = stream.getVideoTracks();
  if (!track) throw new Error("no video track");
  const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 }).readable.getReader();
  return {
    read: async (onFrame) => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        onFrame(value);
      }
    },
    stop: () => {
      void reader.cancel().catch(() => undefined);
      track.stop();
    },
  };
}
