import styles from "./iso-figure.module.css";

type Pt = [number, number];
type Item = { kind: "face" | "line" | "dim" | "hi"; pts: Pt[]; closed: boolean };

const COS = Math.cos(Math.PI / 6);

// Isometric projection into unit space: x and y lie on the ground, z is height.
const P = (x: number, y: number, z: number): Pt => [(x - y) * COS, (x + y) * 0.5 - z];

class Scene {
  items: Item[] = [];

  add(kind: Item["kind"], pts: Pt[], closed = true) {
    this.items.push({ kind, pts, closed });
  }

  box(x: number, y: number, z: number, w: number, d: number, h: number, opts: { grid?: boolean; hi?: boolean } = {}) {
    const top = opts.hi ? "hi" : "face";
    this.add("face", [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)]);
    this.add("face", [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)]);
    this.add(top, [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)]);
    if (opts.grid) {
      const i = 0.2 * Math.min(w, d);
      this.add("dim", [P(x + i, y + i, z + h), P(x + w - i, y + i, z + h), P(x + w - i, y + d - i, z + h), P(x + i, y + d - i, z + h)]);
    }
  }

  ring(x: number, y: number, z: number, r: number, kind: Item["kind"] = "line", n = 48) {
    const pts = Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2;
      return P(x + r * Math.cos(t), y + r * Math.sin(t), z);
    });
    this.add(kind, pts, kind !== "line");
  }

  arc(x: number, y: number, z: number, r: number, a0: number, a1: number, kind: Item["kind"] = "hi") {
    const n = 24;
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const t = a0 + ((a1 - a0) * i) / n;
      return P(x + r * Math.cos(t), y + r * Math.sin(t), z);
    });
    this.add(kind, pts, false);
  }

  cylinder(x: number, y: number, z: number, r: number, h: number) {
    const n = 40;
    const bottom = Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2;
      return P(x + r * Math.cos(t), y + r * Math.sin(t), z);
    });
    const top = bottom.map((_, i) => {
      const t = (i / n) * Math.PI * 2;
      return P(x + r * Math.cos(t), y + r * Math.sin(t), z + h);
    });
    // Visible front half of the bottom rim: the half facing the viewer at +x, +y.
    const front = Array.from({ length: n / 2 + 1 }, (_, i) => {
      const t = -Math.PI / 4 + (i / (n / 2)) * Math.PI;
      return P(x + r * Math.cos(t), y + r * Math.sin(t), z);
    });
    this.add("face", convexHull([...bottom, ...top]), true);
    this.add("line", front, false);
    this.add("face", top, true);
  }

  // Lines on the ground plane, drawn as open polylines.
  lineOnGround(a: [number, number], b: [number, number]) {
    this.add("line", [P(a[0], a[1], 0), P(b[0], b[1], 0)], false);
  }

  // A rectangle standing on the plane y = c, used for lock faces and small details.
  rectOnPlaneY(c: number, x0: number, z0: number, x1: number, z1: number, kind: Item["kind"] = "hi") {
    this.add(kind, [P(x0, c, z0), P(x1, c, z0), P(x1, c, z1), P(x0, c, z1)]);
  }

  polyline(points: [number, number, number][], kind: Item["kind"] = "line") {
    this.add(kind, points.map(([x, y, z]) => P(x, y, z)), false);
  }
}

function convexHull(points: Pt[]): Pt[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Pt[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Pt[] = [];
  for (const p of [...pts].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

type Builder = (s: Scene) => void;

// Each figure is drawn back to front; later items cover earlier ones.
const figures = {
  // Live tool steps: a staircase of blocks, one per step.
  toolSteps: (s) => {
    [0.7, 1.4, 2.1, 2.8].forEach((h, i) => s.box(i * 1.1, 0, 0, 1, 1.2, h, { hi: i === 3 }));
  },
  // Plan or full access: a dial on a base.
  modes: (s) => {
    s.box(0, 0, 0, 3.2, 3.2, 0.3, { grid: true });
    s.ring(1.6, 1.6, 0.3, 1.3);
    s.cylinder(1.6, 1.6, 0.3, 0.8, 0.8);
  },
  // Talk instead of type: a waveform of bars.
  voice: (s) => {
    [0.6, 1.4, 2.2, 1.2, 2.6, 1.0, 0.5].forEach((h, i) => s.box(i * 0.6, 0.6, 0, 0.32, 0.32, h, { hi: i === 4 }));
  },
  // Remote approvals: a device with a request card in front of it.
  approvals: (s) => {
    s.box(0, 0, 0, 2.4, 0.12, 3.4);
    s.rectOnPlaneY(0.12, 0.5, 2.4, 1.9, 2.9, "line");
    s.box(2.8, 1.5, 0, 0.9, 0.9, 0.9, { grid: true, hi: true });
  },
  // One push per run: a fan of sheets with one current.
  pushRuns: (s) => {
    [1.6, 2.0, 2.4].forEach((h, k) => s.box(0, k * 0.4, 0, 2.8, 0.08, h));
    s.box(0, 1.6, 0, 2.8, 0.08, 3.0, { hi: true });
  },
  // Live Activities: progress rings on the ground.
  liveActivity: (s) => {
    s.ring(0, 0, 0, 2.6);
    s.ring(0, 0, 0, 1.8);
    s.ring(0, 0, 0, 1.0);
    s.arc(0, 0, 0, 1.8, -Math.PI / 2, Math.PI / 3);
  },
  // Real builds: a cluster of blocks of different heights.
  builds: (s) => {
    const heights = [
      [1.0, 2.2],
      [1.6, 0.7],
    ];
    heights.forEach((row, i) =>
      row.forEach((h, j) => s.box(i * 1.5, j * 1.5, 0, 1.1, 1.1, h, { grid: true, hi: i === 0 && j === 1 })),
    );
  },
  // Verified artifacts: tiles, one of them verified and raised.
  artifacts: (s) => {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        if (i === 1 && j === 1) continue;
        s.box(i * 1.1, j * 1.1, 0, 0.9, 0.9, 0.2);
      }
    }
    s.box(1.1, 1.1, 0, 0.9, 0.9, 0.9, { grid: true, hi: true });
  },
  // Ports on your tailnet: nodes linked on the ground.
  ports: (s) => {
    s.lineOnGround([0.5, 0.5], [3.0, 0.5]);
    s.lineOnGround([0.5, 0.5], [1.6, 3.0]);
    s.lineOnGround([3.0, 0.5], [1.6, 3.0]);
    s.cylinder(0.5, 0.5, 0, 0.45, 1.0);
    s.cylinder(3.0, 0.5, 0, 0.45, 0.6);
    s.cylinder(1.6, 3.0, 0, 0.45, 1.6);
  },
  // Tailnet only: a vault with a lock.
  vault: (s) => {
    s.box(0, 0, 0, 2.6, 2.6, 1.8, { grid: true });
    s.rectOnPlaneY(2.6, 1.0, 0.4, 1.6, 1.0, "hi");
    s.polyline([
      [1.1, 2.6, 1.0],
      [1.1, 2.6, 1.3],
      [1.3, 2.6, 1.5],
      [1.5, 2.6, 1.3],
      [1.5, 2.6, 1.0],
    ]);
  },
  // Token auth: a stack of coins with a token on top.
  tokens: (s) => {
    s.cylinder(0, 0, 0, 1.1, 0.45);
    s.cylinder(0, 0, 0.45, 1.1, 0.45);
    s.cylinder(0, 0, 0.9, 1.1, 0.45);
    s.cylinder(0, 0, 1.35, 0.5, 0.35);
  },
  // Clean host: a frame holding sealed containers.
  container: (s) => {
    const W = 3.2;
    const H = 2.2;
    s.polyline([[0, 0, 0], [W, 0, 0], [W, W, 0], [0, W, 0], [0, 0, 0]]);
    s.polyline([[0, 0, H], [W, 0, H], [W, W, H], [0, W, H], [0, 0, H]]);
    s.polyline([[0, 0, 0], [0, 0, H]]);
    s.polyline([[W, 0, 0], [W, 0, H]]);
    s.polyline([[0, W, 0], [0, W, H]]);
    s.polyline([[W, W, 0], [W, W, H]]);
    s.box(0.4, 0.4, 0, 1.2, 1.2, 1.0, { grid: true });
    s.box(1.8, 1.6, 0, 1.0, 1.0, 1.5, { hi: true });
  },
} satisfies Record<string, Builder>;

export type FigureName = keyof typeof figures;

const VIEW_W = 320;
const VIEW_H = 140;
const PAD = 14;

function build(name: FigureName) {
  const scene = new Scene();
  figures[name](scene);

  const all = scene.items.flatMap((it) => it.pts);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const k = Math.min((VIEW_W - PAD * 2) / (maxX - minX), (VIEW_H - PAD * 2) / (maxY - minY));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const tx = ([x, y]: Pt): Pt => [VIEW_W / 2 + (x - cx) * k, VIEW_H / 2 + (y - cy) * k];

  return scene.items.map((it) => {
    const d = it.pts.map(tx).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`).join("");
    return { kind: it.kind, d: it.closed ? `${d}Z` : d };
  });
}

export default function IsoFigure({ name, className }: { name: FigureName; className?: string }) {
  const items = build(name);
  return (
    <svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} className={`${styles.svg} ${className ?? ""}`} aria-hidden>
      {items.map((it, i) => (
        <path key={i} d={it.d} className={styles[it.kind]} />
      ))}
    </svg>
  );
}
