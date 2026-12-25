import { BlurStyle, PaintStyle, PointMode, Skia, StrokeCap, type SkCanvas, type SkPaint, type SkPath } from "@shopify/react-native-skia";

import { Palette } from "@/theme/colors/palette";

import {
  EMBER_COUNT,
  EMBER_SIZE,
  EMBER_STEPS,
  GLOW_ALPHA,
  GLOW_BLUR,
  GLOW_DECAY,
  GLYPH_FADE,
  HALO_ALPHA,
  HALO_FROM_STEP,
  HALO_SIZE,
  WORDMARK_MAX_WIDTH,
  WORDMARK_WIDTH_RATIO,
} from "./constants";
import { createEmbers, landingAt, type Ember } from "./embers";
import { WORDMARK_GLYPHS, WORDMARK_HEIGHT, WORDMARK_WIDTH } from "./wordmark";

export type IntroScene = {
  scale: number;
  left: number;
  top: number;
  embers: Ember[];
  glyphs: { path: SkPath; landsAt: number }[];
  dust: SkPaint[];
  halos: SkPaint[];
  fill: SkPaint;
  glow: SkPaint;
};

function dustPaint(color: string, size: number): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(color));
  paint.setStyle(PaintStyle.Stroke);
  paint.setStrokeCap(StrokeCap.Round);
  paint.setStrokeWidth(size);
  return paint;
}

function fillPaint(): SkPaint {
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(Palette.white));
  return paint;
}

export function createScene(width: number, height: number): IntroScene {
  const wordmarkWidth = Math.min(width * WORDMARK_WIDTH_RATIO, WORDMARK_MAX_WIDTH);
  const scale = wordmarkWidth / WORDMARK_WIDTH;
  const paths = WORDMARK_GLYPHS.map(({ path }) => Skia.Path.MakeFromSVGString(path) ?? Skia.Path.Make());
  const glow = fillPaint();
  glow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, GLOW_BLUR, true));
  return {
    scale,
    left: (width - wordmarkWidth) / 2,
    top: (height - WORDMARK_HEIGHT * scale) / 2,
    embers: createEmbers(paths, EMBER_COUNT),
    glyphs: paths.map((path, index) => ({ path, landsAt: landingAt(WORDMARK_GLYPHS[index].right) })),
    dust: EMBER_STEPS.map(({ color }) => dustPaint(color, EMBER_SIZE / scale)),
    halos: EMBER_STEPS.map(({ color }) => dustPaint(color, HALO_SIZE / scale)),
    fill: fillPaint(),
    glow,
  };
}

function ramp(value: number, from: number, to: number) {
  "worklet";
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Draws one frame. `progress` runs 0 to 1 while the word forms, then on past 1 while the glow dies down. */
export function drawScene(canvas: SkCanvas, scene: IntroScene, progress: number) {
  "worklet";
  const { embers, glyphs, dust, halos, fill, glow } = scene;
  canvas.save();
  canvas.translate(scene.left, scene.top);
  canvas.scale(scene.scale, scene.scale);

  const steps: { x: number; y: number }[][] = EMBER_STEPS.map(() => []);
  const last = EMBER_STEPS.length - 1;
  for (let i = 0; i < embers.length; i++) {
    const ember = embers[i];
    if (progress > ember.landsAt + GLYPH_FADE * 2) continue;
    const t = ramp(progress, -0.12, ember.landsAt);
    const rest = 1 - t;
    const a = rest * rest;
    const b = 2 * rest * t;
    const c = t * t;
    const step = t >= 1 ? last : Math.min(last - 1, Math.floor(t * Math.sqrt(t) * last));
    steps[step].push({
      x: a * ember.fromX + b * ember.viaX + c * ember.toX,
      y: a * ember.fromY + b * ember.viaY + c * ember.toY,
    });
  }

  const appear = ramp(progress, 0, 0.16);
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].length === 0) continue;
    if (i >= HALO_FROM_STEP) {
      halos[i].setAlphaf(HALO_ALPHA * appear);
      canvas.drawPoints(PointMode.Points, steps[i], halos[i]);
    }
    dust[i].setAlphaf(EMBER_STEPS[i].alpha * appear);
    canvas.drawPoints(PointMode.Points, steps[i], dust[i]);
  }

  for (let i = 0; i < glyphs.length; i++) {
    const { path, landsAt } = glyphs[i];
    const formed = ramp(progress, landsAt - GLYPH_FADE / 2, landsAt + GLYPH_FADE);
    if (formed === 0) continue;
    const glowing = formed * (1 - ramp(progress, landsAt + GLYPH_FADE, landsAt + GLYPH_FADE + GLOW_DECAY));
    if (glowing > 0) {
      glow.setAlphaf(GLOW_ALPHA * glowing);
      canvas.drawPath(path, glow);
    }
    fill.setAlphaf(formed);
    canvas.drawPath(path, fill);
  }
  canvas.restore();
}
