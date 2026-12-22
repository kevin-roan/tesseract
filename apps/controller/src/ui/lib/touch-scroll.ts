export type TouchScrollOptions = {
  /** Finger travel (px) before a touch counts as a swipe instead of a tap. */
  slop: number;
  /** A finger resting this long (ms) before lifting does not fling. */
  restMs: number;
  /** Time constant (ms) of the fling's exponential slowdown. */
  decayMs: number;
  minVelocity: number;
  maxVelocity: number;
};

/** Turns one finger's vertical travel into whole-row scroll steps (positive = towards newer output), with a fling after release. */
export class TouchScroll {
  private lastY: number | null = null;
  private lastAt = 0;
  private swiping = false;
  private carry = 0;
  private velocity = 0;

  constructor(
    private readonly options: TouchScrollOptions,
    private readonly rowHeight: () => number,
    private readonly scroll: (rows: number) => void,
  ) {}

  down(y: number, at: number): void {
    this.cancel();
    this.lastY = y;
    this.lastAt = at;
  }

  /** Whether the touch is a swipe by now. */
  move(y: number, at: number): boolean {
    if (this.lastY === null) return false;
    const travel = this.lastY - y;
    if (!this.swiping && Math.abs(travel) < this.options.slop) return false;
    const speed = travel / Math.max(at - this.lastAt, 1);
    this.velocity = this.swiping ? (this.velocity + speed) / 2 : speed;
    this.swiping = true;
    this.lastY = y;
    this.lastAt = at;
    this.advance(travel);
    return true;
  }

  /** Whether a fling follows; drive it with `step`. */
  up(at: number): boolean {
    const { restMs, minVelocity, maxVelocity } = this.options;
    const flings = this.swiping && at - this.lastAt < restMs && Math.abs(this.velocity) >= minVelocity;
    this.lastY = null;
    this.swiping = false;
    this.velocity = flings ? Math.min(Math.max(this.velocity, -maxVelocity), maxVelocity) : 0;
    return flings;
  }

  /** Advances the fling by `dt` ms; false once it is over. */
  step(dt: number): boolean {
    if (this.velocity === 0) return false;
    this.advance(this.velocity * dt);
    this.velocity *= Math.exp(-dt / this.options.decayMs);
    if (Math.abs(this.velocity) < this.options.minVelocity) this.velocity = 0;
    return this.velocity !== 0;
  }

  cancel(): void {
    this.lastY = null;
    this.swiping = false;
    this.carry = 0;
    this.velocity = 0;
  }

  private advance(pixels: number): void {
    const height = Math.max(this.rowHeight(), 1);
    this.carry += pixels;
    const rows = Math.trunc(this.carry / height);
    if (rows === 0) return;
    this.carry -= rows * height;
    this.scroll(rows);
  }
}
