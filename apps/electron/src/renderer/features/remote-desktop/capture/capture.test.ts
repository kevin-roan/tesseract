import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CaptureStart } from "../../../../shared/contracts/remoteDesktop";
import { CaptureStream, type CaptureOutput } from "./capture-stream";
import type { EncoderOutput, FrameEncoder } from "./encoders";
import { h264Codecs, targetSize } from "./model";

describe("capture model", () => {
  it("scales down to the longest edge with even sizes", () => {
    expect(targetSize({ width: 3840, height: 2160 }, 1600)).toEqual({ width: 1600, height: 900 });
    expect(targetSize({ width: 801, height: 601 }, 1600)).toEqual({ width: 800, height: 600 });
    expect(targetSize({ width: 1080, height: 2400 }, 1200)).toEqual({ width: 540, height: 1200 });
  });

  it("picks the lowest H.264 level that carries the stream", () => {
    expect(h264Codecs({ width: 1280, height: 720 }, 30)[0]).toBe("avc1.42E01F");
    expect(h264Codecs({ width: 1600, height: 900 }, 30)[0]).toBe("avc1.42E028");
    expect(h264Codecs({ width: 3840, height: 2160 }, 30)[0]).toBe("avc1.42E033");
  });
});

describe("CaptureStream", () => {
  const request: CaptureStart = { streamId: 1, captureId: "screen:0:0", codec: "h264", maxSize: 1600, maxFps: 10, bitRate: 1_000_000 };
  let emit: (frame: VideoFrame) => void;
  let finish: () => void;
  let encoded: boolean[];
  let encoderOutput: EncoderOutput;
  let congested: boolean;
  let output: { [K in keyof CaptureOutput]: ReturnType<typeof vi.fn> };
  const stopSource = vi.fn();
  let stream: CaptureStream;

  const frame = (width = 1920, height = 1080) => ({ displayWidth: width, displayHeight: height, close: vi.fn() }) as unknown as VideoFrame;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    encoded = [];
    congested = false;
    output = { started: vi.fn(), frame: vi.fn(() => Promise.resolve(congested)), ended: vi.fn() };
    const encoder: FrameEncoder = {
      busy: () => false,
      configure: () => Promise.resolve(),
      encode: (_frame, keyFrame) => {
        encoded.push(keyFrame);
        encoderOutput.onChunk(new Uint8Array([1]), keyFrame);
      },
      close: vi.fn(),
    };
    stream = new CaptureStream(request, output as unknown as CaptureOutput, {
      open: () =>
        Promise.resolve({
          read: (onFrame) => {
            emit = onFrame;
            return new Promise<void>((resolve) => (finish = resolve));
          },
          stop: stopSource,
        }),
      encoder: (_codec, handlers) => {
        encoderOutput = handlers;
        return encoder;
      },
      scale: (value) => value,
    });
    void stream.run();
    await vi.advanceTimersByTimeAsync(1_000);
  });
  afterEach(() => {
    stream.stop();
    vi.useRealTimers();
  });

  it("announces its size, starts with a key frame and honours the frame rate", async () => {
    for (let index = 0; index < 10; index++) {
      emit(frame());
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(output.started).toHaveBeenCalledExactlyOnceWith({ width: 1600, height: 900, sourceWidth: 1920, sourceHeight: 1080 });
    expect(encoded[0]).toBe(true);
    expect(encoded.length).toBeLessThanOrEqual(3);
  });

  it("still sends the last frame after skipping, and a key frame while nothing moves", async () => {
    emit(frame());
    await vi.advanceTimersByTimeAsync(10);
    emit(frame());
    await vi.advanceTimersByTimeAsync(500);
    expect(encoded).toEqual([true, false]);
    stream.requestKeyFrame();
    await vi.advanceTimersByTimeAsync(200);
    expect(encoded).toEqual([true, false, true]);
  });

  it("announces a new size with a key frame", async () => {
    emit(frame());
    await vi.advanceTimersByTimeAsync(200);
    emit(frame(800, 600));
    await vi.advanceTimersByTimeAsync(200);
    expect(output.started).toHaveBeenLastCalledWith({ width: 800, height: 600, sourceWidth: 800, sourceHeight: 600 });
    expect(encoded).toEqual([true, true]);
  });

  it("pauses while the connection is congested", async () => {
    stream.tune(request.bitRate, 60);
    congested = true;
    for (let index = 0; index < 50; index++) {
      emit(frame());
      await vi.advanceTimersByTimeAsync(20);
    }
    expect(encoded.length).toBeLessThan(13);
  });

  it("reports the end of the source once, and nothing after a stop", async () => {
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(output.ended).toHaveBeenCalledExactlyOnceWith("source-gone", null);
    expect(stopSource).toHaveBeenCalled();
    encoderOutput.onError(new Error("late"));
    expect(output.ended).toHaveBeenCalledOnce();
  });
});
