// The garden's plant, drawn from one number: 0 is a seed in the ground, 7 an open flower. Its foot is at 0,0 and it grows
// up to about 95 units. One path for each colour, so a growing plant moves six paths on the UI thread and no more.

export const PLANT_COLOURS = ['stem', 'leafDark', 'leafLight', 'petal', 'inner', 'core'] as const;
export type PlantColour = (typeof PLANT_COLOURS)[number];
export type PlantPaths = Record<PlantColour, string>;

export const FULL_GROWN = 7;

/** Height of the stem at each whole stage. */
const HEIGHTS = [0, 19, 33, 46, 57, 67, 76, 82];
/** Each leaf: height on the stem, side, length, angle when open, and the stage at which it comes. */
const LEAVES = [
  [13, 1, 12, 20, 0.45],
  [13, -1, 11, 24, 0.55],
  [24, -1, 27, 24, 1.45],
  [34, 1, 31, 28, 2.3],
  [45, -1, 28, 34, 3.2],
  [55, 1, 23, 40, 4],
  [64, -1, 17, 46, 4.8],
];
// Outlines one unit long, as a start point and then curves of three points each.
const LEAF_UPPER = [0, 0, 0.16, -0.25, 0.6, -0.36, 1, -0.1, 0.68, -0.1, 0.3, -0.05, 0, 0];
const LEAF_LOWER = [0, 0, 0.3, -0.05, 0.68, -0.1, 1, -0.1, 0.78, 0.16, 0.3, 0.2, 0, 0];
const PETAL = [
  0, 0, -0.34, -0.2, -0.56, -0.72, -0.3, -0.94, -0.18, -1.02, -0.08, -1.0, 0, -0.92, 0.08, -1.0,
  0.18, -1.02, 0.3, -0.94, 0.56, -0.72, 0.34, -0.2, 0, 0,
];
const FAN = [-2, 2, -1, 1, 0];

const f = (n: number): string => {
  'worklet';
  return String(Math.round(n * 100) / 100);
};
const clamp = (x: number) => {
  'worklet';
  return Math.max(0, Math.min(1, x));
};
const ease = (t: number) => {
  'worklet';
  return 1 - Math.pow(1 - t, 3);
};

/** An outline scaled, turned (degrees) and moved into place. */
function placed(
  shape: number[],
  x: number,
  y: number,
  scaleX: number,
  scaleY: number,
  turn: number
): string {
  'worklet';
  const c = Math.cos((turn * Math.PI) / 180);
  const s = Math.sin((turn * Math.PI) / 180);
  let d = '';
  for (let i = 0; i < shape.length; i += 2) {
    const px = shape[i];
    const py = shape[i + 1];
    // Turned first, then scaled: a mirrored leaf turns the other way by itself.
    const qx = (px * c - py * s) * scaleX + x;
    const qy = (px * s + py * c) * scaleY + y;
    d += `${i === 0 ? 'M' : i % 6 === 2 ? 'C' : ' '}${f(qx)} ${f(qy)}`;
  }
  return `${d}Z`;
}

export function plantPaths(grown: number): PlantPaths {
  'worklet';
  const g = Math.max(0, Math.min(FULL_GROWN, grown));
  const out: PlantPaths = {
    stem: 'M0 0',
    leafDark: 'M0 0',
    leafLight: 'M0 0',
    petal: 'M0 0',
    inner: 'M0 0',
    core: 'M0 0',
  };
  if (g < 0.02) return out;

  const stage = Math.min(FULL_GROWN - 1, Math.floor(g));
  const h = HEIGHTS[stage] + (HEIGHTS[stage + 1] - HEIGHTS[stage]) * (g - stage);
  const bend = (y: number) => {
    'worklet';
    return 4.2 * Math.sin((y / 82) * 4.1) * Math.min(1, h / 40);
  };
  const half = (y: number) => {
    'worklet';
    return (
      (1.05 + (1.5 * h) / 82) * (1 - (0.55 * y) / h) +
      2.6 * Math.exp(-y / 2.6) * Math.min(1, h / 30)
    );
  };

  let up = '';
  let down = '';
  for (let i = 0; i <= 10; i++) {
    const y = (h * i) / 10;
    up += `${i ? 'L' : 'M'}${f(bend(y) - half(y))} ${f(-y)}`;
    down = `L${f(bend(y) + half(y))} ${f(-y)}${down}`;
  }
  out.stem = `${up}${down}Z`;

  for (let i = 0; i < LEAVES.length; i++) {
    const [at, side, length, open, from] = LEAVES[i];
    const u = clamp((g - from) / 0.9);
    if (u < 0.01) continue;
    const size = ease(u) * length;
    const first = length < 13;
    const y = Math.min(first ? Math.min(at, h * 0.86) : at, h);
    const turn = 82 - (82 - open) * ease(u) * (first ? 0.8 : 1);
    const tall = first ? size * 1.25 : size;
    out.leafLight += placed(LEAF_UPPER, bend(y), -y, side * size, tall, -turn);
    out.leafDark += placed(LEAF_LOWER, bend(y), -y, side * size, tall, -turn);
  }

  const bud = ease(clamp((g - 4.7) / 0.8));
  if (bud > 0.02) {
    const open = ease(clamp((g - 5.5) / 1.5));
    const x = bend(h);
    const tilt = Math.atan2(bend(h) - bend(h - 4), 4) * 57.3;
    const petal = (turn: number, size: number, wide: number) => {
      'worklet';
      // The outline is narrowed before it is turned, so the petal keeps its shape.
      const narrow = PETAL.map((v, i) => (i % 2 ? v : v * wide));
      return placed(narrow, x, -h, size, size, tilt + turn);
    };
    for (let q = -1; q <= 1; q += 2) out.leafDark += petal(q * (28 + 64 * open), 6.5 * bud, 0.8);
    for (let i = 0; i < FAN.length; i++) {
      out.petal += petal(FAN[i] * (9 + 63 * open), (8.5 + 4 * open) * bud, 0.72 + 0.28 * open);
      if (open > 0.05)
        out.inner += petal(
          36 * open + FAN[i] * (6 + 66 * open),
          (6 + 1.6 * open) * bud,
          0.7 + 0.3 * open
        );
    }
    if (open > 0.1) {
      const r = 2.7 * open;
      out.core = `M${f(x - r)} ${f(-h)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`;
    }
  }
  return out;
}
