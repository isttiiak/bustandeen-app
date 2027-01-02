// The drawing tools of the āyah cards: each answers with the `d` of an SVG path. No random numbers that change: the same card is
// drawn the same way in the small preview, on the screen and in the picture that is sent.

const f = (n: number) => Math.round(n * 10) / 10;
const at = (x: number, y: number) => `${f(x)} ${f(y)}`;
const polar = (cx: number, cy: number, r: number, turn: number) =>
  at(cx + r * Math.sin(turn), cy - r * Math.cos(turn));
const TURN = Math.PI * 2;

/** Numbers from 0 to 1 that look random and are always the same for a seed (mulberry32). */
export function dice(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dot = (x: number, y: number, r: number) =>
  `M${at(x - r, y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

export const box = (x: number, y: number, w: number, h: number) =>
  `M${at(x, y)}h${f(w)}v${f(h)}h${f(-w)}Z`;

/** Small dots all over a part of the card, but never in `words`: behind Arabic a dot could be read as part of a letter. */
export function dust(
  seed: number,
  n: number,
  top: number,
  bottom: number,
  r: number,
  words: { side: number; top: number; bottom: number }
): string {
  const roll = dice(seed);
  let d = '';
  for (let i = 0; i < n; i++) {
    const x = roll() * 1080;
    const y = top + roll() * (bottom - top);
    const size = r * (0.35 + roll() * 0.65);
    const free = x < words.side || x > 1080 - words.side || y < words.top || y > words.bottom;
    if (free) d += dot(x, y, size);
  }
  return d;
}

/** A star with four long points, for a night sky. */
export const spark = (x: number, y: number, r: number) =>
  `M${at(x, y - r)}Q${at(x, y)} ${at(x + r, y)}Q${at(x, y)} ${at(x, y + r)}Q${at(x, y)} ${at(x - r, y)}Q${at(x, y)} ${at(x, y - r)}Z`;

/** The eight-pointed star made of two squares. */
export function star8(x: number, y: number, r: number): string {
  const points = Array.from({ length: 16 }, (_, i) =>
    polar(x, y, i % 2 ? r * 0.7654 : r, (i * TURN) / 16)
  );
  return `M${points.join('L')}Z`;
}

/** Stars that touch at their points: what is left between them are crosses. */
export function starGrid(
  x: number,
  y: number,
  cols: number,
  rows: number,
  r: number,
  take: (col: number, row: number) => boolean = () => true,
  size = r
): string {
  let d = '';
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++)
      if (take(col, row)) d += star8(x + r + col * 2 * r, y + r + row * 2 * r, size);
  return d;
}

/** The lines inside such a star: a wheel of eight, as a mason draws it. */
export function starLines(x: number, y: number, cols: number, rows: number, r: number): string {
  let d = '';
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const cx = x + r + col * 2 * r;
      const cy = y + r + row * 2 * r;
      const wheel = Array.from({ length: 8 }, (_, i) =>
        polar(cx, cy, r * 0.765, ((i * 3 + 0.5) * TURN) / 8)
      );
      d += `M${wheel.join('L')}Z`;
      // Across the crosses, so that the lines run on from star to star.
      const gx = cx + r;
      const gy = cy + r;
      d += `M${at(gx - r * 0.293, gy)}L${at(gx, gy - r * 0.293)}L${at(gx + r * 0.293, gy)}L${at(gx, gy + r * 0.293)}Z`;
    }
  return d;
}

/** A pointed arch: straight sides up to `spring`, then two curves that meet in a point at `top`. */
export function arch(left: number, right: number, top: number, spring: number, bottom: number) {
  const mid = (left + right) / 2;
  const w = mid - left;
  const h = spring - top;
  return (
    `M${at(left, bottom)}L${at(left, spring)}` +
    `C${at(left, spring - h * 0.5)} ${at(mid - w * 0.52, top + h * 0.34)} ${at(mid, top)}` +
    `C${at(mid + w * 0.52, top + h * 0.34)} ${at(right, spring - h * 0.5)} ${at(right, spring)}` +
    `L${at(right, bottom)}Z`
  );
}

/** The moon a few days old, open to the right. */
export const crescent = (x: number, y: number, r: number) =>
  `M${at(x + r * 0.643, y - r * 0.766)}A${f(r)} ${f(r)} 0 1 0 ${at(x + r * 0.643, y + r * 0.766)}` +
  `A${f(r * 0.84)} ${f(r * 0.84)} 0 1 1 ${at(x + r * 0.643, y - r * 0.766)}Z`;

/** An onion dome with its finial. */
export function dome(x: number, base: number, r: number): string {
  const top = base - r * 1.75;
  return (
    `M${at(x - r * 0.9, base)}C${at(x - r * 1.28, base - r * 0.72)} ${at(x - r * 0.42, base - r * 1.2)} ${at(x, top)}` +
    `C${at(x + r * 0.42, base - r * 1.2)} ${at(x + r * 1.28, base - r * 0.72)} ${at(x + r * 0.9, base)}Z` +
    box(x - r * 0.025 - 1, top - r * 0.42, r * 0.05 + 2, r * 0.46) +
    dot(x, top - r * 0.14, r * 0.07) +
    crescent(x, top - r * 0.52, r * 0.13)
  );
}

/** A slim tower with a balcony and a pointed roof. */
export function minaret(x: number, base: number, w: number, h: number): string {
  const top = base - h;
  return (
    box(x - w / 2, top + h * 0.2, w, h * 0.8) +
    box(x - w * 0.85, top + h * 0.36, w * 1.7, h * 0.025) +
    box(x - w * 0.72, top + h * 0.385, w * 1.44, h * 0.02) +
    box(x - w * 0.7, top + h * 0.185, w * 1.4, h * 0.02) +
    `M${at(x - w * 0.55, top + h * 0.19)}Q${at(x - w * 0.5, top + h * 0.1)} ${at(x, top)}Q${at(x + w * 0.5, top + h * 0.1)} ${at(x + w * 0.55, top + h * 0.19)}Z` +
    crescent(x, top - w * 0.22, w * 0.2)
  );
}

/** A mosque: a hall, a large dome between two small ones, and two towers. `s` is its half width. */
export function mosque(x: number, base: number, s: number): string {
  return (
    box(x - s * 0.72, base - s * 0.42, s * 1.44, s * 0.44) +
    box(x - s * 0.36, base - s * 0.56, s * 0.72, s * 0.2) +
    dome(x, base - s * 0.55, s * 0.36) +
    dome(x - s * 0.54, base - s * 0.41, s * 0.17) +
    dome(x + s * 0.54, base - s * 0.41, s * 0.17) +
    minaret(x - s * 0.86, base, s * 0.13, s * 1.5) +
    minaret(x + s * 0.86, base, s * 0.13, s * 1.5)
  );
}

/** Lit windows and doors of that mosque. */
export function mosqueLights(x: number, base: number, s: number): string {
  const door = (cx: number, w: number, h: number) =>
    arch(cx - w / 2, cx + w / 2, base - h, base - h * 0.62, base);
  return (
    door(x, s * 0.17, s * 0.32) +
    [-0.54, -0.3, 0.3, 0.54].map((dx) => door(x + dx * s, s * 0.09, s * 0.2)).join('')
  );
}

/** A band of hills, dunes or water from one edge to the other, down to `bottom`. */
export function hills(
  width: number,
  bottom: number,
  y: number,
  swell: number,
  waves: number,
  shift: number
): string {
  const steps = 36;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps;
    const a = Math.sin((t * waves + shift) * TURN);
    const b = Math.sin((t * waves * 1.9 + shift * 2.3) * TURN) * 0.35;
    return at(t * width, y - (a + b) * swell);
  });
  return `M${at(0, bottom)}L${points.join('L')}L${at(width, bottom)}Z`;
}

/** A leaf from its stalk to its tip. */
export function leaf(x: number, y: number, turn: number, long: number, wide: number): string {
  const side = (sign: number, t: number, w: number) =>
    at(
      x + Math.sin(turn) * long * t + Math.cos(turn) * wide * w * sign,
      y - Math.cos(turn) * long * t + Math.sin(turn) * wide * w * sign
    );
  const tip = polar(x, y, long, turn);
  return `M${at(x, y)}C${side(1, 0.25, 0.9)} ${side(1, 0.7, 0.75)} ${tip}C${side(-1, 0.7, 0.75)} ${side(-1, 0.25, 0.9)} ${at(x, y)}Z`;
}

export interface Branch {
  stem: string;
  leaves: string;
  tip: readonly [number, number];
}

/** A branch that bends as it grows, with leaves on both sides, larger near the root. */
export function branch(
  x: number,
  y: number,
  turn: number,
  bend: number,
  long: number,
  pairs: number,
  size: number
): Branch {
  const steps = pairs * 2;
  let px = x;
  let py = y;
  let stem = `M${at(px, py)}`;
  let leaves = '';
  for (let i = 1; i <= steps; i++) {
    const a = turn + (bend * i) / steps;
    px += (Math.sin(a) * long) / steps;
    py -= (Math.cos(a) * long) / steps;
    stem += `L${at(px, py)}`;
    const s = size * (1.05 - (0.6 * i) / steps);
    leaves += leaf(px, py, a + (i % 2 ? 0.85 : -0.85), s, s * 0.3);
  }
  leaves += leaf(px, py, turn + bend, size * 0.55, size * 0.17);
  return { stem, leaves, tip: [px, py] };
}

/** A ring of pointed petals. */
export function petals(
  x: number,
  y: number,
  from: number,
  to: number,
  n: number,
  shift = 0,
  wide = 0.5
): string {
  return Array.from({ length: n }, (_, i) => {
    const mid = ((i + shift) * TURN) / n;
    const half = (TURN / n) * wide;
    const belly = from + (to - from) * 0.55;
    return (
      `M${polar(x, y, from, mid - half * 0.7)}Q${polar(x, y, belly, mid - half * 1.15)} ${polar(x, y, to, mid)}` +
      `Q${polar(x, y, belly, mid + half * 1.15)} ${polar(x, y, from, mid + half * 0.7)}Z`
    );
  }).join('');
}

export const ringOfDots = (x: number, y: number, r: number, n: number, size: number, shift = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = ((i + shift) * TURN) / n;
    return dot(x + r * Math.sin(a), y - r * Math.cos(a), size);
  }).join('');

/** A hanging lantern, its ring at (x, y). `s` is its height. Body, glass and the lines on the glass apart. */
export function lantern(x: number, y: number, s: number) {
  const w = s * 0.26;
  const cap = y + s * 0.3;
  const waist = y + s * 0.56;
  const foot = y + s * 0.84;
  const glass =
    `M${at(x - w * 0.62, cap)}L${at(x - w, waist)}L${at(x - w * 0.55, foot)}` +
    `L${at(x + w * 0.55, foot)}L${at(x + w, waist)}L${at(x + w * 0.62, cap)}Z`;
  const body =
    `M${at(x - w * 0.8, cap)}C${at(x - w * 0.8, y + s * 0.18)} ${at(x - w * 0.16, y + s * 0.17)} ${at(x, y + s * 0.05)}` +
    `C${at(x + w * 0.16, y + s * 0.17)} ${at(x + w * 0.8, y + s * 0.18)} ${at(x + w * 0.8, cap)}Z` +
    box(x - w * 0.9, cap - s * 0.012, w * 1.8, s * 0.03) +
    box(x - w * 0.72, foot, w * 1.44, s * 0.035) +
    `M${at(x - w * 0.5, foot + s * 0.035)}L${at(x, y + s)}L${at(x + w * 0.5, foot + s * 0.035)}Z`;
  const lines =
    glass +
    `M${at(x - w * 0.22, cap)}L${at(x - w * 0.36, waist)}L${at(x - w * 0.2, foot)}` +
    `M${at(x + w * 0.22, cap)}L${at(x + w * 0.36, waist)}L${at(x + w * 0.2, foot)}` +
    `M${at(x - w, waist)}L${at(x + w, waist)}`;
  return { glass, body, lines };
}
