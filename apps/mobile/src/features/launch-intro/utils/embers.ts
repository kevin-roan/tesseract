import type { SkPath } from "@shopify/react-native-skia";

import { EMBER_SEED, FIRST_LANDING, LANDING_JITTER, LANDING_SWEEP, PLUME_COUNT } from "./constants";
import { WORDMARK_GLYPHS, WORDMARK_HEIGHT, WORDMARK_WIDTH } from "./wordmark";

/** One speck of dust in wordmark units: it leaves `from`, bends through `via` and settles on `to`. */
export type Ember = {
  fromX: number;
  fromY: number;
  viaX: number;
  viaY: number;
  toX: number;
  toY: number;
  landsAt: number;
};

type Random = () => number;

type Plume = { anchor: number; angle: number; distance: number; length: number; width: number };

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const MAX_TRIES = 40;

export function seededRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const gaussian = (random: Random) => random() + random() + random() - 1.5;

export const landingAt = (x: number) => FIRST_LANDING + LANDING_SWEEP * (x / WORDMARK_WIDTH);

function createPlumes(random: Random): Plume[] {
  return Array.from({ length: PLUME_COUNT }, (_, index) => ({
    anchor: ((index + 0.5) / PLUME_COUNT) * WORDMARK_WIDTH,
    angle: index * GOLDEN_ANGLE + random() * 0.5,
    distance: 180 + random() * 260,
    length: 800 + random() * 700,
    width: 130 + random() * 110,
  }));
}

function pointInside(path: SkPath, left: number, right: number, random: Random) {
  let x = left;
  let y = 0;
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    x = left + random() * (right - left);
    y = random() * WORDMARK_HEIGHT;
    if (path.contains(x, y)) break;
  }
  return { x, y };
}

export function createEmbers(paths: readonly SkPath[], count: number, seed = EMBER_SEED): Ember[] {
  const random = seededRandom(seed);
  const plumes = createPlumes(random);
  return Array.from({ length: count }, (_, index) => {
    const glyph = index % paths.length;
    const { left, right } = WORDMARK_GLYPHS[glyph];
    const to = pointInside(paths[glyph], left, right, random);
    const nearest = (to.x / WORDMARK_WIDTH) * PLUME_COUNT + gaussian(random) * 1.6;
    const plume = plumes[Math.min(PLUME_COUNT - 1, Math.max(0, Math.floor(nearest)))];
    const along = plume.distance + random() * plume.length;
    const across = gaussian(random) * plume.width * (0.4 + along / 1000);
    const cos = Math.cos(plume.angle);
    const sin = Math.sin(plume.angle);
    const bend = 30 + random() * 150;
    return {
      fromX: plume.anchor + cos * along - sin * across,
      fromY: WORDMARK_HEIGHT / 2 + sin * along + cos * across,
      viaX: plume.anchor + cos * bend - sin * across * 0.15,
      viaY: WORDMARK_HEIGHT / 2 + sin * bend + cos * across * 0.15,
      toX: to.x,
      toY: to.y,
      landsAt: landingAt(to.x) + (random() - 0.5) * LANDING_JITTER,
    };
  });
}
