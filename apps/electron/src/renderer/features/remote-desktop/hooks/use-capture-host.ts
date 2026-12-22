import { useEffect } from "react";
import type { CaptureCommand } from "../../../../shared/contracts/remoteDesktop";
import { ipc } from "../../../lib/ipc";
import { CaptureStream } from "../capture/capture-stream";
import { supportedCodecs } from "../capture/encoders";

/** Runs the hidden capture window: main sends commands, encoded frames go back over IPC. */
export function useCaptureHost(): void {
  useEffect(() => {
    const streams = new Map<number, CaptureStream>();
    const stop = (streamId: number) => {
      streams.get(streamId)?.stop();
      streams.delete(streamId);
    };
    const handle = (command: CaptureCommand) => {
      const { streamId } = command;
      if (command.type === "stop") stop(streamId);
      else if (command.type === "image") streams.get(streamId)?.push(command.data);
      else if (command.type === "key-frame") streams.get(streamId)?.requestKeyFrame();
      else if (command.type === "tune") streams.get(streamId)?.tune(command.bitRate, command.maxFps);
      else {
        stop(streamId);
        const stream = new CaptureStream(command, {
          started: (size) => void ipc.remoteDesktop.captureStarted(streamId, size),
          frame: (keyFrame, data) => ipc.remoteDesktop.captureFrame(streamId, keyFrame, data),
          ended: (reason, message) => {
            streams.delete(streamId);
            // A failing H.264 encoder is not offered again, so the next attempt gets JPEG.
            if (reason === "error" && command.codec === "h264") void ipc.remoteDesktop.captureReady(["jpeg"]);
            void ipc.remoteDesktop.captureEnded(streamId, reason, message);
          },
        });
        streams.set(streamId, stream);
        void stream.run();
      }
    };
    const unsubscribe = ipc.remoteDesktop.on("capture", handle);
    let active = true;
    void supportedCodecs().then((codecs) => {
      if (active) return ipc.remoteDesktop.captureReady(codecs);
    });
    return () => {
      active = false;
      unsubscribe();
      for (const streamId of [...streams.keys()]) stop(streamId);
    };
  }, []);
}
