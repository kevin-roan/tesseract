import { DESKTOP_BINARY_HEADER_BYTES, DESKTOP_FRAME_FLAGS } from "@tesseract/protocol";

const NAL_SPS = 7;
const NAL_PPS = 8;
const START_CODE = [0, 0, 0, 1];

/** The NAL units of an Annex B buffer, without their start codes. */
export function splitNalUnits(data: Uint8Array): Uint8Array[] {
  const units: Uint8Array[] = [];
  let start = -1;
  for (let index = 0; index + 2 < data.length; index++) {
    if (data[index] !== 0 || data[index + 1] !== 0 || data[index + 2] !== 1) continue;
    if (start >= 0) units.push(trimTrailingZeros(data.subarray(start, index)));
    start = index + 3;
    index += 2;
  }
  if (start >= 0) units.push(data.subarray(start));
  return units.filter((unit) => unit.length > 0);
}

/** A zero byte before `00 00 01` belongs to the 4-byte start code, never to the unit (it ends with a stop bit). */
function trimTrailingZeros(unit: Uint8Array): Uint8Array {
  let end = unit.length;
  while (end > 0 && unit[end - 1] === 0) end--;
  return unit.subarray(0, end);
}

export function joinNalUnits(units: readonly Uint8Array[]): Uint8Array {
  const joined = new Uint8Array(units.reduce((total, unit) => total + START_CODE.length + unit.length, 0));
  let offset = 0;
  for (const unit of units) {
    joined.set(START_CODE, offset);
    joined.set(unit, offset + START_CODE.length);
    offset += START_CODE.length + unit.length;
  }
  return joined;
}

/** The SPS/PPS of an access unit, apart from the rest. */
export function splitConfig(accessUnit: Uint8Array): { config: Uint8Array | null; picture: Uint8Array } {
  const units = splitNalUnits(accessUnit);
  const isConfig = (unit: Uint8Array) => [NAL_SPS, NAL_PPS].includes((unit[0] ?? 0) & 0x1f);
  const config = units.filter(isConfig);
  if (config.length === 0) return { config: null, picture: accessUnit };
  return { config: joinNalUnits(config), picture: joinNalUnits(units.filter((unit) => !isConfig(unit))) };
}

export function frameMessage(streamId: number, flags: number, payload: Uint8Array): Uint8Array {
  const message = new Uint8Array(DESKTOP_BINARY_HEADER_BYTES + payload.length);
  message[0] = streamId;
  message[1] = flags;
  message.set(payload, DESKTOP_BINARY_HEADER_BYTES);
  return message;
}

function sameBytes(a: Uint8Array | undefined, b: Uint8Array): boolean {
  return a !== undefined && a.length === b.length && a.every((byte, index) => byte === b[index]);
}

/** Turns encoder output into publisher binaries: SPS/PPS alone as `config` when it changed, then the picture. */
export class StreamFramer {
  private readonly configs = new Map<number, Uint8Array>();

  h264(streamId: number, keyFrame: boolean, data: Uint8Array): Uint8Array[] {
    if (!keyFrame) return [frameMessage(streamId, 0, data)];
    const { config, picture } = splitConfig(data);
    const messages: Uint8Array[] = [];
    if (config && !sameBytes(this.configs.get(streamId), config)) {
      this.configs.set(streamId, config);
      messages.push(frameMessage(streamId, DESKTOP_FRAME_FLAGS.config, config));
    }
    if (picture.length > 0) messages.push(frameMessage(streamId, DESKTOP_FRAME_FLAGS.keyFrame, picture));
    return messages;
  }

  jpeg(streamId: number, data: Uint8Array): Uint8Array[] {
    return [frameMessage(streamId, DESKTOP_FRAME_FLAGS.keyFrame, data)];
  }

  reset(streamId: number): void {
    this.configs.delete(streamId);
  }

  clear(): void {
    this.configs.clear();
  }
}
