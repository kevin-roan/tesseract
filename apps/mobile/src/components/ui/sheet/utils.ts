const CLOSE_DISTANCE = 96;
const CLOSE_VELOCITY = 800;

export function closesSheet(translation: number, velocity: number): boolean {
  "worklet";
  return translation > CLOSE_DISTANCE || velocity > CLOSE_VELOCITY;
}
