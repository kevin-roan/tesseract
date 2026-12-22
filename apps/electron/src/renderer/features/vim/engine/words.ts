import { atLineEnd, classAt, isEmptyLine, lineStart, nextChar, previousChar } from "./text";

/** Vim's `inc`: 1 on a new line, 2 on a line end, -1 at the end of the text. */
type Step = -1 | 0 | 1 | 2;

/** A cursor that walks like Vim's `inc_cursor`/`dec_cursor`, so word motions follow its rules exactly. */
export class Walker {
  constructor(
    readonly text: string,
    public at: number,
    readonly big: boolean,
  ) {}

  get kind(): number {
    return classAt(this.text, this.at, this.big);
  }

  get atLineStart(): boolean {
    return this.at === lineStart(this.text, this.at);
  }

  get onEmptyLine(): boolean {
    return isEmptyLine(this.text, this.at);
  }

  forward(): Step {
    if (this.at >= this.text.length) return -1;
    const wasBreak = this.text[this.at] === "\n";
    this.at = nextChar(this.text, this.at);
    if (wasBreak) return 1;
    return atLineEnd(this.text, this.at) ? 2 : 0;
  }

  back(): Step {
    if (this.at <= 0) return -1;
    this.at = previousChar(this.text, this.at);
    return this.text[this.at] === "\n" ? 1 : 0;
  }

  /** Like `forward`, without resting on the line end. */
  forwardSkippingEnd(): Step {
    const step = this.forward();
    return step >= 1 && !this.atLineStart ? this.forward() : step;
  }

  backSkippingEnd(): Step {
    const step = this.back();
    return step === 1 && !this.atLineStart ? this.back() : step;
  }

  /** Leaves the walker just past the run of `kind`; false at the edge of the text. */
  skip(kind: number, step: () => Step): boolean {
    while (this.kind === kind) if (step() === -1) return false;
    return true;
  }
}

export function wordForward(walker: Walker, count: number, stopAtLineEnd: boolean): boolean {
  for (let left = count; left > 0; left -= 1) {
    const kind = walker.kind;
    const lastLine = !walker.text.includes("\n", walker.at);
    const stops = stopAtLineEnd && left === 1;
    let step = walker.forward();
    if (step === -1 || (step >= 1 && lastLine)) return false;
    if (step >= 1 && stops) return true;
    if (kind !== 0) {
      while (walker.kind === kind) {
        step = walker.forward();
        if (step === -1 || (step >= 1 && stops)) return true;
      }
    }
    while (walker.kind === 0) {
      if (walker.onEmptyLine) break;
      step = walker.forward();
      if (step === -1 || (step >= 1 && (lastLine || stops))) return true;
    }
  }
  return true;
}

export function wordEnd(walker: Walker, count: number, stop: boolean, stopAtEmptyLine: boolean): boolean {
  const forward = () => walker.forward();
  for (let left = count; left > 0; left -= 1) {
    const kind = walker.kind;
    let onEmptyLine = false;
    if (walker.forward() === -1) return false;
    if (walker.kind === kind && kind !== 0) {
      if (!walker.skip(kind, forward)) return false;
    } else if (!(stop && left === count) || kind === 0) {
      while (walker.kind === 0) {
        if (stopAtEmptyLine && walker.onEmptyLine) {
          onEmptyLine = true;
          break;
        }
        if (walker.forward() === -1) return false;
      }
      if (!onEmptyLine && !walker.skip(walker.kind, forward)) return false;
    }
    if (!onEmptyLine) walker.back();
  }
  return true;
}

export function wordBack(walker: Walker, count: number, stop: boolean): boolean {
  for (let left = count; left > 0; left -= 1) {
    const kind = walker.kind;
    if (walker.back() === -1) return false;
    let onEmptyLine = false;
    if (!(stop && left === count) || kind === walker.kind || kind === 0) {
      while (walker.kind === 0) {
        if (walker.onEmptyLine) {
          onEmptyLine = true;
          break;
        }
        if (walker.back() === -1) return true;
      }
      if (!onEmptyLine && !walker.skip(walker.kind, () => walker.back())) return true;
    }
    if (!onEmptyLine) walker.forward();
  }
  return true;
}

export function wordEndBack(walker: Walker, count: number, stopAtLineEnd: boolean): boolean {
  for (let left = count; left > 0; left -= 1) {
    const kind = walker.kind;
    let step = walker.back();
    if (step === -1) return false;
    if (stopAtLineEnd && step === 1) return true;
    if (kind !== 0) {
      while (walker.kind === kind) {
        step = walker.back();
        if (step === -1 || (stopAtLineEnd && step === 1)) return true;
      }
    }
    while (walker.kind === 0) {
      if (walker.onEmptyLine) break;
      step = walker.back();
      if (step === -1 || (stopAtLineEnd && step === 1)) return true;
    }
  }
  return true;
}
