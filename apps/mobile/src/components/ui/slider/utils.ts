export type SliderRange = { min: number; max: number; step: number };

export const SliderSize = { track: 4, thumb: 24 } as const;

export function snapTo(value: number, { min, max, step }: SliderRange): number {
  "worklet";
  const stepped = min + Math.round((value - min) / step) * step;
  return Number(Math.min(max, Math.max(min, stepped)).toFixed(4));
}

export function fractionOf(value: number, { min, max }: SliderRange): number {
  "worklet";
  if (max <= min) return 0;
  return Math.min(1, Math.max(0, (value - min) / (max - min)));
}

/** The value under a finger `x` from the left of a slider `width` wide; the thumb stays inside both ends. */
export function valueAt(x: number, width: number, range: SliderRange): number {
  "worklet";
  const travel = width - SliderSize.thumb;
  if (travel <= 0) return range.min;
  return snapTo(range.min + ((x - SliderSize.thumb / 2) / travel) * (range.max - range.min), range);
}
