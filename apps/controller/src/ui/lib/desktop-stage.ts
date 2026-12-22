import { clampView, contentRect, followPan, fromSource, IDENTITY_VIEW, isIdentityView, panView, toSource, zoomView, type ViewTransform } from "./desktop-view";
import type { Point, Rect } from "./gestures";

export type DesktopStageOptions = { maxZoom: number; followMargin: number; ringMs: number };

/**
 * The page's zoom and pan over the canvas that `FrameCanvas` letterboxes into the stage, plus what is drawn on top of
 * it: the trackpad cursor and the long-press ring. Converts between client px and normalised source positions.
 */
export class DesktopStage {
  private view: ViewTransform = IDENTITY_VIEW;
  private cursorAt: Point = { x: 0.5, y: 0.5 };

  constructor(
    private readonly stage: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly cursor: HTMLElement,
    private readonly options: DesktopStageOptions,
  ) {
    const resize = new ResizeObserver(() => this.apply(clampView(this.view, this.base(), this.viewport(), this.options.maxZoom)));
    resize.observe(stage);
    resize.observe(canvas);
  }

  get cursorPosition(): Point {
    return this.cursorAt;
  }

  /** The drawn frame in client px. */
  content(): Rect {
    return contentRect(this.base(), this.view);
  }

  toSource(point: Point, clampToEdge = false): Point | null {
    return toSource(point, this.content(), clampToEdge);
  }

  zoom(factor: number, center: Point, pan: Point): void {
    this.apply(zoomView(this.view, factor, center, pan, this.base(), this.viewport(), this.options.maxZoom));
  }

  pan(dx: number, dy: number): void {
    this.apply(panView(this.view, dx, dy, this.base(), this.viewport(), this.options.maxZoom));
  }

  resetZoom(): void {
    this.apply(IDENTITY_VIEW);
  }

  showCursor(visible: boolean): void {
    this.cursor.hidden = !visible;
    this.renderCursor();
  }

  /** Moves the cursor to a normalised position; `follow` pans a zoomed page to keep it in sight. */
  setCursor(position: Point, follow = false): void {
    this.cursorAt = position;
    if (follow && !isIdentityView(this.view)) {
      const pan = followPan(fromSource(position, this.content()), this.viewport(), this.options.followMargin);
      if (pan.x || pan.y) this.pan(pan.x, pan.y);
    }
    this.renderCursor();
  }

  showRing(point: Point): void {
    const origin = this.stage.getBoundingClientRect();
    const ring = document.createElement("div");
    ring.className = "desktop-ring";
    ring.style.left = `${point.x - origin.left}px`;
    ring.style.top = `${point.y - origin.top}px`;
    this.stage.append(ring);
    setTimeout(() => ring.remove(), this.options.ringMs);
  }

  private apply(view: ViewTransform): void {
    this.view = view;
    this.canvas.style.transform = isIdentityView(view) ? "" : `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
    this.renderCursor();
  }

  private renderCursor(): void {
    if (this.cursor.hidden) return;
    const origin = this.stage.getBoundingClientRect();
    const point = fromSource(this.cursorAt, this.content());
    this.cursor.style.transform = `translate(${point.x - origin.left}px, ${point.y - origin.top}px)`;
  }

  /** The canvas at zoom 1: layout offsets ignore the transform. */
  private base(): Rect {
    const origin = this.stage.getBoundingClientRect();
    return {
      left: origin.left + this.canvas.offsetLeft,
      top: origin.top + this.canvas.offsetTop,
      width: this.canvas.offsetWidth,
      height: this.canvas.offsetHeight,
    };
  }

  /** The stage without the padding the app's floating chrome covers. */
  private viewport(): Rect {
    const origin = this.stage.getBoundingClientRect();
    const style = getComputedStyle(this.stage);
    const top = parseFloat(style.paddingTop) || 0;
    const bottom = parseFloat(style.paddingBottom) || 0;
    return { left: origin.left, top: origin.top + top, width: origin.width, height: origin.height - top - bottom };
  }
}
