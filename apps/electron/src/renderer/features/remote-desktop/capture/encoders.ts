import type { DesktopCodec } from "@tesseract/protocol";
import { JPEG_QUALITY, LOW_BIT_RATE, MAX_ENCODE_QUEUE, PROBE_SIZE } from "./constants";
import { h264Codecs, type Size } from "./model";

export interface EncoderSettings extends Size {
  bitRate: number;
  maxFps: number;
}

export interface FrameEncoder {
  busy(): boolean;
  configure(settings: EncoderSettings): Promise<void>;
  /** Encodes and closes the frame, which has the configured size. */
  encode(frame: VideoFrame, keyFrame: boolean): void;
  close(): void;
}

export interface EncoderOutput {
  onChunk(data: Uint8Array, keyFrame: boolean): void;
  onError(error: Error): void;
}

async function h264Config(settings: EncoderSettings): Promise<VideoEncoderConfig | null> {
  for (const codec of h264Codecs(settings, settings.maxFps)) {
    const config: VideoEncoderConfig = {
      codec,
      width: settings.width,
      height: settings.height,
      bitrate: settings.bitRate,
      framerate: settings.maxFps,
      latencyMode: "realtime",
      avc: { format: "annexb" },
    };
    const support = await VideoEncoder.isConfigSupported(config).catch(() => null);
    if (support?.supported) return config;
  }
  return null;
}

/** What this computer can encode; JPEG always works. */
export async function supportedCodecs(): Promise<DesktopCodec[]> {
  if (typeof VideoEncoder === "undefined") return ["jpeg"];
  return (await h264Config({ ...PROBE_SIZE, bitRate: LOW_BIT_RATE, maxFps: 30 })) ? ["h264", "jpeg"] : ["jpeg"];
}

function h264Encoder({ onChunk, onError }: EncoderOutput): FrameEncoder {
  const encoder = new VideoEncoder({
    output: (chunk) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      onChunk(data, chunk.type === "key");
    },
    error: onError,
  });
  return {
    busy: () => encoder.encodeQueueSize >= MAX_ENCODE_QUEUE,
    configure: async (settings) => {
      const config = await h264Config(settings);
      if (!config) throw new Error(`H.264 at ${settings.width}x${settings.height} is not supported here`);
      if (encoder.state !== "closed") encoder.configure(config);
    },
    encode: (frame, keyFrame) => {
      if (encoder.state === "configured") encoder.encode(frame, { keyFrame });
      frame.close();
    },
    close: () => {
      if (encoder.state !== "closed") encoder.close();
    },
  };
}

function jpegEncoder({ onChunk, onError }: EncoderOutput): FrameEncoder {
  const canvas = new OffscreenCanvas(2, 2);
  const context = canvas.getContext("2d", { alpha: false });
  let quality: number = JPEG_QUALITY.normal;
  let working = false;
  let closed = false;
  return {
    busy: () => working,
    configure: async (settings) => {
      canvas.width = settings.width;
      canvas.height = settings.height;
      quality = settings.bitRate < LOW_BIT_RATE ? JPEG_QUALITY.low : JPEG_QUALITY.normal;
    },
    encode: (frame) => {
      working = true;
      context?.drawImage(frame, 0, 0, canvas.width, canvas.height);
      frame.close();
      canvas
        .convertToBlob({ type: "image/jpeg", quality })
        .then(async (blob) => {
          const data = new Uint8Array(await blob.arrayBuffer());
          if (!closed) onChunk(data, true);
        })
        .catch((error: unknown) => {
          if (!closed) onError(error instanceof Error ? error : new Error(String(error)));
        })
        .finally(() => {
          working = false;
        });
    },
    close: () => {
      closed = true;
    },
  };
}

export function createEncoder(codec: DesktopCodec, output: EncoderOutput): FrameEncoder {
  return codec === "h264" ? h264Encoder(output) : jpegEncoder(output);
}
