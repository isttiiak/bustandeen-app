import { memo, type ReactElement } from 'react';
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

import {
  CARD_WIDTH as W,
  colouringOf,
  heightOf,
  roomOf,
  type Colouring,
  type LookId,
  type Room,
  type ShapeId,
} from './looks';
import {
  arch,
  box,
  branch,
  crescent,
  dice,
  dot,
  dust,
  hills,
  lantern,
  leaf,
  mosque,
  mosqueLights,
  petals,
  ringOfDots,
  spark,
  star8,
  starGrid,
  starLines,
} from './shapes';

// The pictures behind the words. Each is drawn for its shape, not cropped from one: what stands at the top or the bottom keeps
// clear of the words (`roomOf`).

interface Scene {
  c: Colouring;
  /** Height of the card. */
  h: number;
  shape: ShapeId;
  room: Room;
}

const MID = W / 2;
const pick = <T,>(shape: ShapeId, story: T, portrait: T, square: T): T =>
  shape === 'story' ? story : shape === 'portrait' ? portrait : square;

/** Where the words stand, with a little air. */
const wordsIn = (room: Room, h: number) => ({
  side: room.side - 24,
  top: room.top - 16,
  bottom: h - room.bottom + 16,
});

/** Soft light around a point. Used with `url(#glow)`. */
function Glow({ x, y, r, strength = 0.5 }: { x: number; y: number; r: number; strength?: number }) {
  return <Circle cx={x} cy={y} r={r} fill="url(#glow)" opacity={strength} />;
}

function Mihrab({ c, h, shape }: Scene) {
  const edge = pick(shape, 74, 58, 50);
  const top = pick(shape, 230, 78, 48);
  const spring = top + pick(shape, 380, 320, 260);
  const foot = h - pick(shape, 250, 58, 42);
  const r = 54;
  const cols = Math.ceil(W / (2 * r));
  const inner = (d: number) =>
    arch(edge + d, W - edge - d, top + d * 1.35, spring + d * 0.3, foot - d);
  return (
    <>
      <G opacity={0.5}>
        <Path d={starGrid(0, 0, cols, Math.ceil(h / (2 * r)), r)} fill={c.near} />
        <Path
          d={starLines(0, 0, cols, Math.ceil(h / (2 * r)), r)}
          stroke={c.line}
          strokeWidth={1.6}
          fill="none"
          opacity={0.5}
        />
        <Path
          d={starGrid(0, 0, cols, Math.ceil(h / (2 * r)), r)}
          stroke={c.line}
          strokeWidth={2}
          fill="none"
          opacity={0.55}
        />
      </G>
      <Path d={inner(-16)} fill={c.ground[2]} stroke={c.line} strokeWidth={3} />
      <Path d={inner(0)} fill={c.panel} stroke={c.line} strokeWidth={7} />
      <Glow x={MID} y={spring - 40} r={430} strength={0.5} />
      <Path d={inner(20)} stroke={c.line} strokeWidth={2} fill="none" opacity={0.8} />
      <Path d={inner(34)} stroke={c.line} strokeWidth={1.2} fill="none" opacity={0.45} />
      <Path
        d={
          petals(MID, top + pick(shape, 168, 126, 98), 9, pick(shape, 46, 36, 29), 8) +
          ringOfDots(MID, top + pick(shape, 168, 126, 98), pick(shape, 60, 47, 38), 16, 3)
        }
        fill={c.line}
      />
    </>
  );
}

function Night({ c, h, shape, room }: Scene) {
  const ground = h - pick(shape, 250, 72, 48);
  const s = pick(shape, 186, 140, 104);
  const moon = pick(shape, [812, 250, 92], [858, 142, 66], [918, 112, 46]) as [
    number,
    number,
    number,
  ];
  const roll = dice(7);
  const words = wordsIn(room, h);
  const sparks = Array.from({ length: pick(shape, 16, 12, 10) }, () => {
    const [x, y, size] = [60 + roll() * (W - 120), 50 + roll() * h * 0.5, 9 + roll() * 13];
    if (Math.hypot(x - moon[0], y - moon[1]) < moon[2] * 2) return '';
    return y + size < words.top || x + size < words.side || x - size > W - words.side
      ? spark(x, y, size)
      : '';
  }).join('');
  return (
    <>
      <Glow x={MID} y={ground} r={720} strength={0.5} />
      <Glow x={moon[0]} y={moon[1]} r={moon[2] * 4} strength={0.55} />
      <Path d={dust(3, 190, 0, h * 0.78, 3.4, wordsIn(room, h))} fill={c.line} opacity={0.5} />
      <Path d={sparks} fill={c.line} opacity={0.7} />
      <Path d={crescent(...moon)} fill={c.line} />
      <Path
        d={
          hills(W, h, ground + 6, 12, 1.4, 0.2) +
          mosque(150, ground + 14, s * 0.62) +
          mosque(950, ground + 14, s * 0.52)
        }
        fill={c.far}
      />
      <Path
        d={
          box(0, ground + 18, W, h) +
          hills(W, h, ground + 24, 9, 1, 0.55) +
          mosque(MID + 30, ground + 26, s)
        }
        fill={c.near}
      />
      <Path d={mosqueLights(MID + 30, ground + 26, s)} fill={c.line} opacity={0.85} />
    </>
  );
}

function Dawn({ c, h, shape, room }: Scene) {
  const horizon = h - room.bottom + pick(shape, 210, 190, 130);
  const s = pick(shape, 190, 150, 104);
  return (
    <>
      <Glow x={MID} y={horizon} r={620} strength={0.95} />
      {[150, 250, 370, 510].map((r, i) => (
        <Circle
          key={r}
          cx={MID}
          cy={horizon}
          r={r * pick(shape, 1, 0.8, 0.58)}
          stroke={c.line}
          strokeWidth={2}
          fill="none"
          opacity={0.34 - i * 0.07}
        />
      ))}
      <Circle cx={MID} cy={horizon} r={pick(shape, 92, 74, 54)} fill={c.line} />
      <Path d={dust(11, 70, 0, h * 0.35, 2.8, wordsIn(room, h))} fill={c.line} opacity={0.6} />
      <Path d={hills(W, h, horizon + 34, 24, 1.3, 0.1)} fill={c.far} opacity={0.55} />
      <Path d={hills(W, h, horizon + 70, 22, 1.1, 0.62)} fill={c.far} />
      <Path
        d={
          hills(W, h, horizon + 104, 16, 0.9, 0.3) +
          mosque(250, horizon + 112, s) +
          leafyTrees(horizon + 104, shape)
        }
        fill={c.near}
      />
      <Path d={mosqueLights(250, horizon + 112, s)} fill={c.line} opacity={0.8} />
    </>
  );
}

/** Date palms on the right of the dawn. */
function leafyTrees(base: number, shape: ShapeId): string {
  const size = pick(shape, 1, 0.8, 0.58);
  return [
    [830, 210],
    [905, 160],
    [975, 190],
  ]
    .map(([x = 0, tall = 0]) => palm(x, base + 16, tall * size))
    .join('');
}

function palm(x: number, base: number, tall: number): string {
  const top = base - tall;
  const w = tall * 0.035;
  const trunk = `M${x - w} ${base}Q${x + w * 2} ${base - tall / 2} ${x - w * 0.6} ${top}L${x + w * 0.8} ${top}Q${x + w * 4} ${base - tall / 2} ${x + w * 1.4} ${base}Z`;
  const crown = [-2.1, -1.55, -1, -0.45, 0.1, 0.6, 1.1, 1.65, 2.15]
    .map((a) => leaf(x, top, a, tall * (0.42 - Math.abs(a) * 0.03), tall * 0.05))
    .join('');
  return trunk + crown;
}

function Geometry({ c, h, shape, room }: Scene) {
  const r = 67.5;
  const cols = 8;
  const rows = Math.ceil(h / (2 * r));
  const y = (h - rows * 2 * r) / 2;
  const grid = starGrid(0, y, cols, rows, r);
  const d = pick(shape, 84, 84, 78);
  return (
    <>
      <Path d={grid} fill={c.near} />
      <Path d={starGrid(0, y, cols, rows, r, undefined, r * 0.56)} fill={c.far} />
      <G mask="url(#calm)">
        <Path d={grid} stroke={c.line} strokeWidth={2.6} fill="none" />
        <Path
          d={starLines(0, y, cols, rows, r)}
          stroke={c.line}
          strokeWidth={1.8}
          fill="none"
          opacity={0.8}
        />
      </G>
      <Rect
        x={d}
        y={room.top - d - 24}
        width={W - 2 * d}
        height={h - room.top - room.bottom + 2 * d + 40}
        rx={30}
        fill={c.ground[1]}
        opacity={0.95}
      />
      <Rect
        x={d}
        y={room.top - d - 24}
        width={W - 2 * d}
        height={h - room.top - room.bottom + 2 * d + 40}
        rx={30}
        stroke={c.line}
        strokeWidth={4}
        fill="none"
      />
      <Rect
        x={d + 13}
        y={room.top - d - 11}
        width={W - 2 * d - 26}
        height={h - room.top - room.bottom + 2 * d + 14}
        rx={20}
        stroke={c.line}
        strokeWidth={1.5}
        fill="none"
        opacity={0.6}
      />
    </>
  );
}

function Manuscript({ c, h, shape, room }: Scene) {
  const x = 46;
  const y = pick(shape, 200, 46, 40);
  const foot = h - pick(shape, 210, 46, 40);
  const t = 62;
  const w = W - 2 * x;
  const tall = foot - y;
  // As many flowers as fit, so that both ends of each side close with a whole one.
  const across = Math.round((w - 2 * t) / 62);
  const down = Math.round((tall - 2 * t) / 62);
  let flowers = '';
  let buds = '';
  const place = (cx: number, cy: number, i: number, upright: boolean) => {
    if (i % 2) {
      const a = upright ? 0 : Math.PI / 2;
      for (const side of [0, Math.PI])
        buds +=
          leaf(cx, cy, a + side, 27, 9) +
          leaf(cx, cy, a + side + 0.9, 20, 6) +
          leaf(cx, cy, a + side - 0.9, 20, 6);
    } else flowers += petals(cx, cy, 5, 23, 8, 0, 0.46);
  };
  for (let i = 0; i < across; i++) {
    const cx = x + t + ((i + 0.5) * (w - 2 * t)) / across;
    place(cx, y + t / 2, i, false);
    place(cx, foot - t / 2, i, false);
  }
  for (let i = 0; i < down; i++) {
    const cy = y + t + ((i + 0.5) * (tall - 2 * t)) / down;
    place(x + t / 2, cy, i, true);
    place(W - x - t / 2, cy, i, true);
  }
  const corners = [
    [x + t / 2, y + t / 2],
    [W - x - t / 2, y + t / 2],
    [x + t / 2, foot - t / 2],
    [W - x - t / 2, foot - t / 2],
  ] as const;
  const inside = x + t + 20;
  return (
    <>
      <Path d={dust(5, 240, 0, h, 2.6, wordsIn(room, h))} fill={c.line} opacity={0.16} />
      <Rect
        x={x - 12}
        y={y - 12}
        width={w + 24}
        height={tall + 24}
        stroke={c.line}
        strokeWidth={2}
        fill="none"
      />
      <Path
        d={
          box(x, y, w, t) +
          box(x, foot - t, w, t) +
          box(x, y + t, t, tall - 2 * t) +
          box(W - x - t, y + t, t, tall - 2 * t)
        }
        fill={c.near}
      />
      <Path d={flowers} fill={c.line} />
      <Path d={buds} fill={c.glow} opacity={0.75} />
      <Path
        d={corners.map(([cx, cy]) => box(cx - t / 2, cy - t / 2, t, t)).join('')}
        fill={c.line}
      />
      <Path d={corners.map(([cx, cy]) => star8(cx, cy, 27)).join('')} fill={c.far} />
      <Path d={corners.map(([cx, cy]) => petals(cx, cy, 3, 16, 8)).join('')} fill={c.glow} />
      <Rect x={x} y={y} width={w} height={tall} stroke={c.line} strokeWidth={5} fill="none" />
      <Rect
        x={x + t}
        y={y + t}
        width={w - 2 * t}
        height={tall - 2 * t}
        stroke={c.line}
        strokeWidth={5}
        fill="none"
      />
      <Rect
        x={inside}
        y={y + t + 20}
        width={W - 2 * inside}
        height={tall - 2 * t - 40}
        stroke={c.line}
        strokeWidth={1.6}
        fill="none"
        opacity={0.75}
      />
      <Path
        d={[
          [inside, y + t + 20, 2.356],
          [W - inside, y + t + 20, -2.356],
          [inside, foot - t - 20, 0.785],
          [W - inside, foot - t - 20, -0.785],
        ]
          .map(
            ([cx = 0, cy = 0, a = 0]) =>
              leaf(cx, cy, a, 50, 13) + leaf(cx, cy, a - 0.6, 38, 9) + leaf(cx, cy, a + 0.6, 38, 9)
          )
          .join('')}
        fill={c.line}
        opacity={0.85}
      />
    </>
  );
}

function Garden({ c, h, shape, room }: Scene) {
  const k = pick(shape, 1.2, 0.92, 0.7);
  const sets = [
    // From the top left and the bottom right, as if leaning in over the page.
    branch(-20, 150 * k, 1.15, 0.75, 560 * k, 9, 92 * k),
    branch(-20, -20, 2.0, -0.6, 470 * k, 8, 78 * k),
    branch(70 * k, -30, 2.75, 0.5, 350 * k, 6, 84 * k),
    branch(W + 20, h - 150 * k, 1.15 + Math.PI, 0.75, 560 * k, 9, 92 * k),
    branch(W + 20, h + 20, 2.0 + Math.PI, -0.6, 470 * k, 8, 78 * k),
    branch(W - 70 * k, h + 30, 2.75 + Math.PI, 0.5, 350 * k, 6, 84 * k),
  ];
  const back = sets.filter((_, i) => i % 3 === 1);
  const front = sets.filter((_, i) => i % 3 !== 1);
  const blooms = [
    [108 * k, 96 * k, 62 * k],
    [256 * k, 62 * k, 40 * k],
    [56 * k, 250 * k, 36 * k],
    [W - 108 * k, h - 96 * k, 62 * k],
    [W - 256 * k, h - 62 * k, 40 * k],
    [W - 56 * k, h - 250 * k, 36 * k],
  ] as const;
  return (
    <>
      <Glow x={MID} y={h / 2} r={620} strength={0.5} />
      <Path d={back.map((b) => b.leaves).join('')} fill={c.far} opacity={0.75} />
      <Path
        d={front.map((b) => b.stem).join('')}
        stroke={c.near}
        strokeWidth={4}
        fill="none"
        strokeLinecap="round"
      />
      <Path d={front.map((b) => b.leaves).join('')} fill={c.near} />
      <Path
        d={blooms.map(([x, y, r]) => petals(x, y, 0, r, 6, 0, 0.62)).join('')}
        fill={c.glow}
        stroke={c.line}
        strokeWidth={2}
      />
      <Path
        d={blooms.map(([x, y, r]) => petals(x, y, r * 0.1, r * 0.55, 6, 0.5, 0.4)).join('')}
        fill={c.line}
        opacity={0.55}
      />
      <Path d={blooms.map(([x, y, r]) => dot(x, y, r * 0.17)).join('')} fill={c.line} />
      <Path
        d={dust(21, 26, h * 0.06, h * 0.94, 5, wordsIn(room, h))}
        fill={c.line}
        opacity={0.18}
      />
    </>
  );
}

function Lanterns({ c, h, shape, room }: Scene) {
  const k = pick(shape, 1, 0.8, 0.6);
  const hung = [
    { x: 150, drop: 120, s: 270 },
    { x: 345, drop: 20, s: 200 },
    { x: 540, drop: 175, s: 330 },
    { x: 735, drop: 30, s: 200 },
    { x: 930, drop: 105, s: 270 },
  ].map(({ x, drop, s }) => ({
    x,
    y: drop * k + pick(shape, 90, 0, 0),
    s: s * k,
  }));
  const drawn = hung.map(({ x, y, s }) => lantern(x, y, s));
  const r = 54;
  const rows = pick(shape, 2, 1, 1);
  return (
    <>
      {hung.map(({ x, y, s }) => (
        <Glow key={x} x={x} y={y + s * 0.58} r={s * 1.15} strength={0.55} />
      ))}
      <Path d={starGrid(0, h - rows * 2 * r + 30, 10, rows, r)} fill={c.far} />
      <Path
        d={starGrid(0, h - rows * 2 * r + 30, 10, rows, r)}
        stroke={c.line}
        strokeWidth={1.6}
        fill="none"
        opacity={0.4}
      />
      <Path
        d={hung.map(({ x, y }) => `M${x} 0V${y + 14}`).join('')}
        stroke={c.line}
        strokeWidth={2.5}
        opacity={0.8}
      />
      <Path d={drawn.map((l) => l.glass).join('')} fill={c.glow} opacity={0.85} />
      <Path
        d={hung.map(({ x, y, s }) => dot(x, y + s * 0.6, s * 0.075)).join('')}
        fill={c.text}
        opacity={0.9}
      />
      <Path
        d={drawn.map((l) => l.lines).join('')}
        stroke={c.near}
        strokeWidth={3.2}
        fill="none"
        strokeLinejoin="round"
      />
      <Path d={drawn.map((l) => l.body).join('')} fill={c.line} />
      <Path d={dust(31, 60, 40, h * 0.9, 3, wordsIn(room, h))} fill={c.glow} opacity={0.35} />
    </>
  );
}

function Tiles({ c, h, shape }: Scene) {
  const cols = pick(shape, 9, 12, 15);
  const rows = pick(shape, 3, 2, 2);
  const r = W / cols / 2;
  const band = rows * 2 * r;
  const gap = r * 0.05;
  const stars = (take?: (col: number, row: number) => boolean, size = r - gap) =>
    [0, h - band].map((y) => starGrid(0, y, cols, rows, r, take, size)).join('');
  const edges = [band, h - band];
  return (
    <>
      <Path d={box(0, 0, W, band) + box(0, h - band, W, band)} fill={c.glow} />
      <Path d={stars((x, y) => (x + y) % 2 === 0)} fill={c.near} />
      <Path d={stars((x, y) => (x + y) % 2 === 1)} fill={c.far} />
      <Path d={stars(undefined, r * 0.56)} fill={c.line} />
      <Path d={stars(undefined, r * 0.38)} fill={c.glow} />
      <Path d={edges.map((y) => box(0, y - 9, W, 18)).join('')} fill={c.far} />
      <Path
        d={edges
          .flatMap((y) => Array.from({ length: 36 }, (_, i) => star8(15 + i * 30, y, 6)))
          .join('')}
        fill={c.line}
      />
    </>
  );
}

function Medallion({ c, h, shape }: Scene) {
  const y = pick(shape, 120, 10, -26);
  const k = pick(shape, 1, 0.8, 0.62);
  const r = (n: number) => n * k;
  return (
    <>
      <Glow x={MID} y={y} r={r(900)} strength={0.6} />
      <Path d={petals(MID, y, r(330), r(440), 32, 0.5, 0.42)} fill={c.near} />
      <Path
        d={petals(MID, y, r(300), r(400), 32, 0, 0.5)}
        fill={c.far}
        stroke={c.line}
        strokeWidth={2}
      />
      <Path d={ringOfDots(MID, y, r(425), 32, r(5))} fill={c.line} />
      <Circle cx={MID} cy={y} r={r(300)} fill={c.near} stroke={c.line} strokeWidth={5} />
      <Path d={petals(MID, y, r(205), r(286), 16, 0, 0.48)} fill={c.line} opacity={0.95} />
      <Path d={petals(MID, y, r(215), r(262), 16, 0, 0.3)} fill={c.near} />
      <Path d={petals(MID, y, r(205), r(270), 16, 0.5, 0.28)} fill={c.line} opacity={0.6} />
      <Circle cx={MID} cy={y} r={r(200)} fill={c.far} stroke={c.line} strokeWidth={4} />
      <Path
        d={petals(MID, y, r(60), r(188), 8, 0, 0.5)}
        stroke={c.line}
        strokeWidth={3}
        fill={c.near}
      />
      <Path d={petals(MID, y, r(60), r(150), 8, 0.5, 0.34)} fill={c.line} />
      <Path d={star8(MID, y, r(62))} fill={c.line} />
      <Path d={star8(MID, y, r(38))} fill={c.near} />
      <Path
        d={Array.from({ length: 17 }, (_, i) => {
          const a = Math.PI / 2 + (Math.PI * i) / 16;
          return `M${MID + Math.sin(a) * r(460)} ${y - Math.cos(a) * r(460)}L${MID + Math.sin(a) * r(i % 2 ? 490 : 540)} ${y - Math.cos(a) * r(i % 2 ? 490 : 540)}`;
        }).join('')}
        stroke={c.line}
        strokeWidth={2.5}
        opacity={0.65}
      />
      <Path
        d={Array.from({ length: 17 }, (_, i) => {
          const a = Math.PI / 2 + (Math.PI * i) / 16;
          const d = r(i % 2 ? 498 : 552);
          return dot(MID + Math.sin(a) * d, y - Math.cos(a) * d, r(6));
        }).join('')}
        fill={c.line}
        opacity={0.8}
      />
    </>
  );
}

function Desert({ c, h, shape, room }: Scene) {
  const y = h - room.bottom + pick(shape, 150, 110, 80);
  const moon = pick(shape, [820, 270, 80], [880, 130, 52], [960, 92, 34]) as [
    number,
    number,
    number,
  ];
  const k = pick(shape, 1, 0.78, 0.55);
  const dune = (top: number, peak: number, lean: number) =>
    `M0 ${h}L0 ${top + 60 * k}C${peak * 0.4} ${top + 50 * k} ${peak * 0.75} ${top - lean * k} ${peak} ${top - lean * k}` +
    `C${peak + (W - peak) * 0.3} ${top - lean * k * 0.9} ${peak + (W - peak) * 0.6} ${top + 70 * k} ${W} ${top + 40 * k}L${W} ${h}Z`;
  /** The side in the shadow: it falls away from the crest. */
  const shade = (top: number, peak: number, lean: number) =>
    `M${peak} ${top - lean * k}C${peak + (W - peak) * 0.3} ${top - lean * k * 0.9} ${peak + (W - peak) * 0.6} ${top + 70 * k} ${W} ${top + 40 * k}L${W} ${h}L${peak - 130 * k} ${h}` +
    `C${peak + 130 * k} ${top + 190 * k} ${peak - 90 * k} ${top + 70 * k} ${peak} ${top - lean * k}Z`;
  return (
    <>
      <Glow x={MID - 150} y={y} r={640} strength={0.75} />
      <Path d={dust(41, 110, 0, h * 0.5, 2.8, wordsIn(room, h))} fill={c.line} opacity={0.5} />
      <Glow x={moon[0]} y={moon[1]} r={moon[2] * 3.6} strength={0.5} />
      <Path d={crescent(...moon)} fill={c.line} />
      <Path d={dune(y, 700, 90)} fill={c.far} opacity={0.6} />
      <Path d={dune(y + 90 * k, 330, 80)} fill={c.far} />
      <Path d={shade(y + 90 * k, 330, 80)} fill={c.near} opacity={0.45} />
      <Path d={dune(y + 200 * k, 760, 85)} fill={c.near} />
      <Path d={shade(y + 200 * k, 760, 85)} fill={c.ground[0]} opacity={0.28} />
      <Path
        d={palm(170, y + 176 * k, 190 * k) + palm(238, y + 180 * k, 140 * k)}
        fill={c.shadow ?? c.ground[0]}
        opacity={0.85}
      />
    </>
  );
}

function Sea({ c, h, shape, room }: Scene) {
  const y = h - room.bottom + pick(shape, 130, 110, 76);
  const moon = pick(shape, [MID, 300, 74], [MID, 112, 50], [960, 92, 34]) as [
    number,
    number,
    number,
  ];
  const k = pick(shape, 1, 0.8, 0.6);
  const path = Array.from({ length: 13 }, (_, i) => {
    const wide = (26 + i * 15) * k;
    return `M${MID - wide + (i % 2 ? 22 : -18)} ${y + 24 + i * 25 * k}h${wide * 2}`;
  }).join('');
  return (
    <>
      <Glow x={moon[0]} y={moon[1]} r={moon[2] * 5} strength={0.5} />
      <Glow x={MID} y={y} r={520} strength={0.45} />
      <Path d={dust(51, 110, 0, y - 60, 2.8, wordsIn(room, h))} fill={c.line} opacity={0.5} />
      <Path d={crescent(...moon)} fill={c.line} />
      {[0, 1, 2, 3, 4].map((i) => (
        <Path
          key={i}
          d={hills(W, h, y + i * 74 * k, (9 + i * 5) * k, 2.4 - i * 0.28, i * 0.37)}
          fill={i < 4 ? c.far : c.near}
          opacity={i < 4 ? 0.34 + i * 0.13 : 0.9}
          stroke={c.glow}
          strokeWidth={2}
          strokeOpacity={0.35}
        />
      ))}
      <Path d={path} stroke={c.line} strokeWidth={5 * k} strokeLinecap="round" opacity={0.5} />
    </>
  );
}

function Simple({ c, h, shape, room }: Scene) {
  const d = pick(shape, 56, 48, 44);
  const top = pick(shape, room.top - 70, d, d);
  const foot = pick(shape, h - room.bottom + 60, h - d, h - d);
  const mark = (y: number) => star8(MID, y, 17) + dot(MID - 36, y, 4) + dot(MID + 36, y, 4);
  return (
    <>
      <Glow x={MID} y={h * 0.42} r={700} strength={0.7} />
      <Path
        d={`M${MID - 62} ${top}H${d}V${foot}H${MID - 62}M${MID + 62} ${top}H${W - d}V${foot}H${MID + 62}`}
        stroke={c.line}
        strokeWidth={2}
        fill="none"
        opacity={0.8}
      />
      <Path d={mark(top) + mark(foot)} fill={c.line} />
    </>
  );
}

const SCENES: Record<LookId, (s: Scene) => ReactElement> = {
  mihrab: Mihrab,
  night: Night,
  dawn: Dawn,
  geometry: Geometry,
  manuscript: Manuscript,
  garden: Garden,
  lanterns: Lanterns,
  tiles: Tiles,
  medallion: Medallion,
  desert: Desert,
  sea: Sea,
  simple: Simple,
};

/** The picture of a card, `width` dp wide. */
export const ShareArt = memo(function ShareArt({
  look,
  colour,
  shape,
  width,
}: {
  look: LookId;
  colour: number;
  shape: ShapeId;
  width: number;
}) {
  const c = colouringOf(look, colour);
  const h = heightOf(shape);
  const room = roomOf(look, shape);
  return (
    <Svg
      width={width}
      height={(width * h) / W}
      viewBox={`0 0 ${W} ${h}`}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.ground[0]} />
          {/* The words end here: below it a sky may grow bright. */}
          <Stop offset={String(1 - room.bottom / h)} stopColor={c.ground[1]} />
          <Stop offset="1" stopColor={c.ground[2]} />
        </LinearGradient>
        <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={c.glow} stopOpacity="0.7" />
          <Stop offset="0.45" stopColor={c.glow} stopOpacity="0.24" />
          <Stop offset="1" stopColor={c.glow} stopOpacity="0" />
        </RadialGradient>
        <LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity="1" />
          <Stop offset="0.5" stopColor="#ffffff" stopOpacity="0.45" />
          <Stop offset="1" stopColor="#ffffff" stopOpacity="1" />
        </LinearGradient>
        <Mask id="calm">
          <Rect width={W} height={h} fill="url(#fade)" />
        </Mask>
      </Defs>
      <Rect width={W} height={h} fill="url(#ground)" />
      {SCENES[look]({ c, h, shape, room })}
    </Svg>
  );
});
