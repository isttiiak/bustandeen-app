import type { ReactNode } from 'react';
import { Circle, G, Path } from 'react-native-svg';

// Copied from the website (`components/icons/avatarArt.tsx`), drawn with react-native-svg. The drawings of the preset avatars, on a 24 by 24 grid, in one colour: lines, and shapes
// with a soft fill of the same colour. Objects, places, sky, patterns and plants only: never
// a person, an animal or any other living being with a soul (owner's rule, 2026-12-29).

/** A shape with a soft fill. */
const S = ({ d }: { d: string }) => <Path d={d} fill="currentColor" fillOpacity={0.28} />;
/** Lines only. */
const L = ({ d }: { d: string }) => <Path d={d} />;
/** A small solid dot. */
const Dot = ({ x, y, r = 0.9 }: { x: number; y: number; r?: number }) => (
  <Circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />
);

const petals = (n: number, d: string) =>
  Array.from({ length: n }, (_, i) => (
    <G key={i} transform={`rotate(${(360 / n) * i} 12 12)`}>
      <S d={d} />
    </G>
  ));

export const AVATAR_ART = {
  // ── Garden ──
  leaf: (
    <>
      <S d="M5 19C4.5 10.5 10 5 19.5 4.5 19 14 13.5 19.5 5 19z" />
      <L d="M3.5 20.5 14 10M9 15v-4M9 15h4" />
    </>
  ),
  palm: (
    <>
      <S d="M12.5 9.5C10.5 6 7 5.5 4 7.5c3 0 5.5.5 8.5 2zM12.5 9.5c2-3.5 5.5-4 8.5-2-3 0-5.5.5-8.5 2zM12.5 9.5C9 9.5 6.5 11.5 6 15c2-2.5 4-4 6.5-5.5zM12.5 9.5c3.5 0 6 2 6.5 5.5-2-2.5-4-4-6.5-5.5z" />
      <L d="M12.5 9.5c-1 4-1.5 7-1.5 11M7 20.5h9M12.5 9.5c0-2.5.5-4.5 2-6" />
    </>
  ),
  olive: (
    <>
      <L d="M4 20C9 16 14 11 20 4" />
      <S d="M9 15.5c-3 0-5-1.5-5.5-4.5 3 0 5 1.5 5.5 4.5zM13.5 11c-1-2.8-.3-5.2 2-7 1 2.8.3 5.2-2 7zM12 13c2.8-1 5.2-.3 7 2-2.8 1-5.2.3-7-2z" />
      <Circle cx="9.2" cy="8.2" r="1.7" fill="currentColor" fillOpacity={0.28} />
    </>
  ),
  rose: (
    <>
      {petals(6, 'M12 9.8c-2.6-1.8-2.6-5.3 0-7 2.6 1.7 2.6 5.2 0 7z')}
      <Circle cx="12" cy="12" r="1.9" />
    </>
  ),
  // ── Sky ──
  crescent: (
    <>
      <S d="M15 3.5a8.7 8.7 0 1 0 5.7 13.7A7.3 7.3 0 0 1 15 3.5z" />
      <S d="m18.5 6.5.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8L16 9l1.8-.7z" />
    </>
  ),
  star: (
    <>
      <S d="M12 2.5 14.8 5.2h4v4L21.5 12l-2.7 2.8v4h-4L12 21.5l-2.8-2.7h-4v-4L2.5 12l2.7-2.8v-4h4z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  sun: (
    <>
      <Circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity={0.28} />
      <L d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5" />
    </>
  ),
  sunrise: (
    <>
      <S d="M6.5 16a5.5 5.5 0 0 1 11 0z" />
      <L d="M2.5 16h19M5.5 19.5h13M12 4v3M4.5 8l1.8 1.8M19.5 8l-1.8 1.8" />
    </>
  ),
  stars: (
    <>
      <S d="M9.5 5.5 11 10.5 16 12l-5 1.5-1.5 5L8 13.5 3 12l5-1.5z" />
      <S d="m17.5 3 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />
      <Dot x={18.5} y={17.5} r={1.2} />
      <Dot x={14.8} y={20} r={0.8} />
    </>
  ),
  cloud: (
    <>
      <S d="M7 15.5a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.5 1A3.6 3.6 0 0 1 17 15.5z" />
      <L d="M8.5 18.5 7.7 20.5M12.5 18.5l-.8 2M16.5 18.5l-.8 2" />
    </>
  ),
  planet: (
    <>
      <Circle cx="12" cy="12" r="5.3" fill="currentColor" fillOpacity={0.28} />
      <L d="M7.3 14.5C4 17 2.4 19 3 19.8c1 1.3 6.4-1.5 11.5-5.6S22.3 5.6 21.3 4.3c-.6-.8-3 .1-6.3 2.2" />
      <Dot x={5} y={6} />
    </>
  ),
  // ── Masjid ──
  dome: (
    <>
      <S d="M5.5 20v-6.5h13V20z" />
      <S d="M6.5 13.5C6.5 9.5 9.5 8 12 5.5c2.5 2.5 5.5 4 5.5 8z" />
      <L d="M12 5.5v-3M3.5 20h17M10 20v-2.5a2 2 0 0 1 4 0V20" />
    </>
  ),
  arch: (
    <>
      <S d="M4.5 20.5V11C4.5 7 8.5 5.5 12 3c3.5 2.5 7.5 4 7.5 8v9.5h-3.5V13c0-2.2-2-3-4-4.5-2 1.5-4 2.3-4 4.5v7.5z" />
      <L d="M3 20.5h18" />
    </>
  ),
  minaret: (
    <>
      <S d="M9 9c0-2.5 1.7-3.5 3-5 1.3 1.5 3 2.5 3 5z" />
      <S d="M9.5 12h5l1 8.5h-7z" />
      <L d="M7.5 9h9v3h-9zM12 4V2M5.5 20.5h13M12 15v2" />
    </>
  ),
  lantern: (
    <>
      <S d="M8.5 8h7l2 4-2 6h-7l-2-6z" />
      <L d="M9.5 8 12 5l2.5 3M12 5V2.5M9 18l-.5 2.5h7L15 18M12 8v10M6.5 12h11" />
    </>
  ),
  book: (
    <>
      <S d="M12 6.5C9.8 5 6.8 4.5 3 5v13c3.8-.5 6.8 0 9 1.5 2.2-1.5 5.2-2 9-1.5V5c-3.8-.5-6.8 0-9 1.5z" />
      <L d="M12 6.5v13M6 9c1.2 0 2.2.2 3.2.6M6 12.5c1.2 0 2.2.2 3.2.6M18 9c-1.2 0-2.2.2-3.2.6M18 12.5c-1.2 0-2.2.2-3.2.6" />
    </>
  ),
  rehal: (
    <>
      <S d="M12 9C9.5 6.5 6.5 5.5 3 6v5c3.5-.5 6.5.5 9 3 2.5-2.5 5.5-3.5 9-3V6c-3.5-.5-6.5.5-9 3z" />
      <L d="M12 9v5M5 11.5 17 21M19 11.5 7 21" />
    </>
  ),
  tasbih: (
    <>
      {Array.from({ length: 11 }, (_, i) => {
        const a = ((i * 30 + 120) * Math.PI) / 180;
        return (
          <Circle
            key={i}
            cx={(12 + 6.6 * Math.cos(a)).toFixed(2)}
            cy={(9.4 + 6.6 * Math.sin(a)).toFixed(2)}
            r="1.45"
            fill="currentColor"
            fillOpacity={0.28}
          />
        );
      })}
      <L d="M12 16v2" />
      <S d="M12 18l1.7 3.5h-3.4z" />
    </>
  ),
  mat: (
    <>
      <S d="M6 4.5h12v15H6z" />
      <L d="M9 16.5v-5c0-2 1.7-2.7 3-4 1.3 1.3 3 2 3 4v5zM7.5 2.5v2M10.5 2.5v2M13.5 2.5v2M16.5 2.5v2M7.5 19.5v2M10.5 19.5v2M13.5 19.5v2M16.5 19.5v2" />
    </>
  ),
  // ── Land and water ──
  mountain: (
    <>
      <S d="M2.5 19.5 9.5 6l4 7.5L16 10l5.5 9.5z" />
      <L d="m7.3 10.3 2.2 1.7 1.8-1.7" />
    </>
  ),
  wave: (
    <>
      <S d="M3 13c2-1.7 4-1.7 6 0s4 1.7 6 0 4-1.7 6 0v5c-2-1.7-4-1.7-6 0s-4 1.7-6 0-4-1.7-6 0z" />
      <L d="M3 8c2-1.7 4-1.7 6 0s4 1.7 6 0 4-1.7 6 0" />
    </>
  ),
  dunes: (
    <>
      <Circle cx="17" cy="6.5" r="2.3" fill="currentColor" fillOpacity={0.28} />
      <S d="M2.5 19.5C6 17 8 11 11 11c2.5 0 3 4 10.5 8.5z" />
      <L d="M11 11c-1 3 1.5 5.5 0 8.5M14.5 14c2-1.5 4-1.5 7 .5" />
    </>
  ),
  boat: (
    <>
      <S d="M12.5 3.5c4 2.5 6 6 6.5 10.5h-6.5z" />
      <S d="M3.5 16.5h17l-2.5 4h-12z" />
      <L d="M12.5 2.5v14M10 6.5C8.5 9.5 7 12 5 14h5z" />
    </>
  ),
  tent: (
    <>
      <S d="M12 5 21 19.5H3z" />
      <L d="M12 5 9 19.5M12 5l3 14.5M10.8 3 12 5l1.2-2M2 19.5h20" />
    </>
  ),
  bridge: (
    <>
      <S d="M2.5 9.5c6-3 13-3 19 0v8.5h-3.5a6 6 0 0 0-12 0H2.5z" />
      <L d="M2.5 21c1.6-1 3.2-1 4.8 0s3.2 1 4.7 0 3.1-1 4.7 0 3.2 1 4.8 0" />
    </>
  ),
  fountain: (
    <>
      <S d="M3.5 16h17c-.5 2.7-2.5 4-5 4h-7c-2.5 0-4.5-1.3-5-4z" />
      <S d="M8 9.5h8c0 1.9-1.7 2.8-4 2.8s-4-.9-4-2.8z" />
      <L d="M12 12.3V16M12 9.5V4M12 4.5c-.6-2-3-2-3.4.8M12 4.5c.6-2 3-2 3.4.8M6.5 11.5V13M17.5 11.5V13M9.5 22h5" />
    </>
  ),
  // ── Things ──
  compass: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <S d="M16 8l-2.5 5.5L8 16l2.5-5.5z" />
      <L d="M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21" />
    </>
  ),
  hourglass: (
    <>
      <S d="M7 3.5h10c0 4.5-3.5 6-3.5 8.5s3.5 4 3.5 8.5H7c0-4.5 3.5-6 3.5-8.5S7 8 7 3.5z" />
      <L d="M5.5 3.5h13M5.5 20.5h13M12 13v3M9.5 18.5h5" />
    </>
  ),
  cup: (
    <>
      <S d="M4.5 10h12v4a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z" />
      <L d="M16.5 11h1.3a2.3 2.3 0 0 1 0 4.6h-1.5M3.5 21.5h14M8.5 7c-1-1.5 1-2.5 0-4M12.5 7c-1-1.5 1-2.5 0-4" />
    </>
  ),
  key: (
    <>
      <Circle cx="8" cy="8" r="4.5" fill="currentColor" fillOpacity={0.28} />
      <Circle cx="8" cy="8" r="1.3" />
      <L d="M11.2 11.2 20 20M16.5 16.5l2-2M18.8 18.8l1.7-1.7" />
    </>
  ),
  pen: (
    <>
      <S d="M19.5 3.5c1.3 1.3 1 2.7 0 3.7L9.5 17l-4 1 1-4L16.3 4c1-1 2.2-1.3 3.2-.5z" />
      <L d="m14.5 6 3.5 3.5M3.5 21.5c3-1.5 5 1 8 0s4.5-1 7-.5" />
    </>
  ),
  ewer: (
    <>
      <S d="M9.5 8.5h5c.5 2.5 3 3.5 3 7 0 2.5-1.8 4-4 4h-3c-2.2 0-4-1.5-4-4 0-3.5 2.5-4.5 3-7z" />
      <L d="M9.5 8.5 9 5.5h6l-.5 3M12 5.5V3M17 13c1.8-.5 2-3.5 4-4.5M9.3 9.5C5.5 7.5 3 10 3.5 12.5S5.5 15 6.5 15M9 21.5h6" />
    </>
  ),
  // ── Patterns ──
  rosette: (
    <>
      {petals(8, 'M12 9.5 9.8 6.3 12 2.5l2.2 3.8z')}
      <Circle cx="12" cy="12" r="2.5" />
    </>
  ),
  weave: (
    <>
      <S d="M5.5 5.5h13v13h-13z" />
      <L d="M12 2.8 21.2 12 12 21.2 2.8 12z" />
      <S d="M12 8.5 15.5 12 12 15.5 8.5 12z" />
    </>
  ),
  tile: (
    <>
      <S d="M12 2.5 20.2 7.2v9.5L12 21.5l-8.2-4.8V7.2z" />
      <L d="M12 2.5 16 12l-4 9.5L8 12zM3.8 7.2 12 8.5l8.2-1.3M3.8 16.7 12 15.5l8.2 1.2" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type AvatarArtId = keyof typeof AVATAR_ART;
