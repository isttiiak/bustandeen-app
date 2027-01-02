// What an āyah card can look like: twelve pictures, three colourings of each, three shapes. A card is a picture that leaves the
// app, so its colours are its own and do not follow the theme. Every length is in pixels of the finished picture, 1080 wide.
// Nothing alive is drawn, and nothing is written in the pictures themselves.

export const CARD_WIDTH = 1080;

export const SHAPES = [
  /** WhatsApp status, Instagram and Facebook stories. */
  { id: 'story', height: 1920 },
  /** The tallest picture a feed shows whole. */
  { id: 'portrait', height: 1350 },
  { id: 'square', height: 1080 },
] as const;
export type ShapeId = (typeof SHAPES)[number]['id'];
export const heightOf = (shape: ShapeId): number =>
  SHAPES.find((s) => s.id === shape)?.height ?? CARD_WIDTH;

export interface Colouring {
  /** The ground, from top to bottom. */
  ground: readonly [string, string, string];
  /** Lines, stars, gold. */
  line: string;
  /** Shapes: near ones and far ones. */
  near: string;
  far: string;
  /** Light behind things. */
  glow: string;
  /** The āyah; its meaning and the small print; the reference. */
  text: string;
  soft: string;
  accent: string;
  /** What the words lie on besides the ground: a panel of the picture. */
  panel?: string;
  /** Trees in a light desert; elsewhere they are as dark as the top of the sky. */
  shadow?: string;
}

const night = { text: '#fbf6e9', soft: '#dcd9cc' } as const;
const paper = { text: '#1f2418', soft: '#454838' } as const;

export const LOOKS = {
  mihrab: [
    {
      ...night,
      ground: ['#0b2b26', '#0a2420', '#071915'],
      line: '#d9b566',
      near: '#0d3a32',
      far: '#124b40',
      glow: '#3f9c82',
      accent: '#e8c67a',
      panel: '#08211c',
    },
    {
      ...night,
      ground: ['#1a2450', '#141c40', '#0c122c'],
      line: '#d8bd83',
      near: '#1f2c60',
      far: '#2b3b7c',
      glow: '#5d78d0',
      accent: '#ecd199',
      panel: '#10183a',
    },
    {
      ...night,
      ground: ['#4a1624', '#3a111c', '#260a12'],
      line: '#dfb36f',
      near: '#5a1d2e',
      far: '#73283b',
      glow: '#c3566a',
      accent: '#f0c98a',
      panel: '#300e18',
    },
  ],
  night: [
    {
      ...night,
      ground: ['#060b1f', '#0f1c42', '#27407a'],
      line: '#f3dfa8',
      near: '#040814',
      far: '#0d1733',
      glow: '#8fb0f5',
      accent: '#f3d58c',
    },
    {
      ...night,
      ground: ['#071a1c', '#0c3236', '#1c5c5c'],
      line: '#f4e3b4',
      near: '#041011',
      far: '#0a2426',
      glow: '#7fd6c8',
      accent: '#f0d68f',
    },
    {
      ...night,
      ground: ['#150a24', '#2b1746', '#54306f'],
      line: '#f6dcb0',
      near: '#0c0616',
      far: '#1f1035',
      glow: '#c79be8',
      accent: '#f5d295',
    },
  ],
  dawn: [
    {
      ...night,
      ground: ['#1b2350', '#4a3a6e', '#f0a07a'],
      line: '#ffe3b8',
      near: '#171533',
      far: '#3b2c58',
      glow: '#ffc78f',
      accent: '#ffd9a0',
    },
    {
      ...night,
      ground: ['#0f2f45', '#245066', '#f2c48a'],
      line: '#fff0cf',
      near: '#0a2130',
      far: '#1c4356',
      glow: '#ffdf9f',
      accent: '#ffe0a6',
    },
    {
      ...night,
      ground: ['#3a1638', '#6b2a4c', '#f7a86f'],
      line: '#ffe0c0',
      near: '#250d26',
      far: '#4f1e40',
      glow: '#ffbf85',
      accent: '#ffd6a5',
    },
  ],
  geometry: [
    {
      ...night,
      ground: ['#0c3b30', '#0a2f27', '#08231d'],
      line: '#d6b062',
      near: '#0f4a3c',
      far: '#0d4034',
      glow: '#1b6e59',
      accent: '#ecca80',
    },
    {
      ...night,
      ground: ['#191712', '#14120e', '#0e0c09'],
      line: '#c9a45c',
      near: '#262117',
      far: '#1f1b13',
      glow: '#4a3d22',
      accent: '#e9c883',
    },
    {
      ...paper,
      ground: ['#f7f1e3', '#f3ebd9', '#ece2cb'],
      line: '#a87f3a',
      near: '#eadfc6',
      far: '#efe6d2',
      glow: '#fffaf0',
      accent: '#7b5614',
    },
  ],
  manuscript: [
    {
      ...paper,
      ground: ['#faf4e4', '#f6eed9', '#f1e6cb'],
      line: '#b88a35',
      near: '#1f3f7a',
      far: '#2f5aa3',
      glow: '#fffbef',
      accent: '#7d5713',
    },
    {
      ...paper,
      ground: ['#f8f3e6', '#f3ecda', '#ebe1c8'],
      line: '#b08a3c',
      near: '#1d5a48',
      far: '#2b7a62',
      glow: '#fffcf2',
      accent: '#1d5a48',
    },
    {
      ...paper,
      ground: ['#fbf1e4', '#f7e9d8', '#f0dcc6'],
      line: '#b5843a',
      near: '#7c2433',
      far: '#a23a4b',
      glow: '#fff8ee',
      accent: '#7c2433',
    },
  ],
  garden: [
    {
      ...paper,
      ground: ['#f4f6ea', '#eef1e0', '#e3e9d0'],
      line: '#8a6a2a',
      near: '#4f7445',
      far: '#9db98a',
      glow: '#ffffff',
      accent: '#3a5c31',
    },
    {
      ...night,
      ground: ['#16251a', '#122016', '#0c170f'],
      line: '#dfc07a',
      near: '#4d7a50',
      far: '#2b4a31',
      glow: '#3c6444',
      accent: '#e3c684',
    },
    {
      ...paper,
      ground: ['#fdf3ef', '#faeae4', '#f4dcd4'],
      line: '#a5643c',
      near: '#a85d68',
      far: '#e0aaa8',
      glow: '#ffffff',
      accent: '#87394a',
    },
  ],
  lanterns: [
    {
      ...night,
      ground: ['#1c1236', '#171030', '#0e0a20'],
      line: '#e6bb66',
      near: '#2c1d52',
      far: '#241845',
      glow: '#ffb44f',
      accent: '#f3cd86',
    },
    {
      ...night,
      ground: ['#0b2a33', '#09222a', '#06161c'],
      line: '#e3bf74',
      near: '#123e4a',
      far: '#0e333d',
      glow: '#ffc368',
      accent: '#f0d08c',
    },
    {
      ...night,
      ground: ['#3b160f', '#2f110c', '#1e0a07'],
      line: '#ecbd6c',
      near: '#55241a',
      far: '#461c14',
      glow: '#ffae55',
      accent: '#f6cf8d',
    },
  ],
  tiles: [
    {
      ...paper,
      ground: ['#fbf7ec', '#f9f4e6', '#f5eedc'],
      line: '#fbf7ec',
      near: '#17718a',
      far: '#1d3f7d',
      glow: '#d39a35',
      accent: '#1d3f7d',
    },
    {
      ...paper,
      ground: ['#faf7ee', '#f7f3e6', '#f2ecd9'],
      line: '#faf7ee',
      near: '#2f7d5b',
      far: '#14493a',
      glow: '#c9973c',
      accent: '#14493a',
    },
    {
      ...night,
      ground: ['#101b33', '#0e182e', '#0a1122'],
      line: '#0e182e',
      near: '#2b7f95',
      far: '#27498c',
      glow: '#d9a441',
      accent: '#efcb80',
    },
  ],
  medallion: [
    {
      ...night,
      ground: ['#10264d', '#0c1d3d', '#081329'],
      line: '#dcb765',
      near: '#1b3c74',
      far: '#15315f',
      glow: '#3f6ec2',
      accent: '#efcf8b',
    },
    {
      ...night,
      ground: ['#123a31', '#0e2e27', '#091f1a'],
      line: '#dcbb70',
      near: '#1c5446',
      far: '#174639',
      glow: '#3f9f84',
      accent: '#edcf8c',
    },
    {
      ...paper,
      ground: ['#fbf5e8', '#f7efdd', '#f0e5cc'],
      line: '#b28537',
      near: '#ecdcb6',
      far: '#f3e7ca',
      glow: '#ffffff',
      accent: '#7c5613',
    },
  ],
  desert: [
    {
      ...night,
      ground: ['#23163d', '#5a2c52', '#e58a5c'],
      line: '#ffe6bd',
      near: '#5b2a32',
      far: '#8f4540',
      glow: '#ffc58a',
      accent: '#ffd79c',
    },
    {
      ...night,
      ground: ['#0c1531', '#1d2d59', '#5b6ea6'],
      line: '#f4e6c2',
      near: '#1a2347',
      far: '#2c3a6b',
      glow: '#b5c8ff',
      accent: '#f2d796',
    },
    {
      ...paper,
      ground: ['#fbf0dc', '#f9e7c9', '#f3cf9c'],
      line: '#c27f34',
      near: '#c98a4b',
      far: '#e2b273',
      glow: '#fffdf4',
      accent: '#7d4812',
      shadow: '#7a4a22',
    },
  ],
  sea: [
    {
      ...night,
      ground: ['#08182f', '#0d2c4d', '#1c5577'],
      line: '#f2e7c6',
      near: '#061b33',
      far: '#1b5f80',
      glow: '#bfe3f5',
      accent: '#f0dba0',
    },
    {
      ...night,
      ground: ['#062426', '#0a3c3e', '#1b6e68'],
      line: '#f5ebcb',
      near: '#042022',
      far: '#1f7f76',
      glow: '#bdf0e0',
      accent: '#f1dd9f',
    },
    {
      ...paper,
      ground: ['#f3f8f7', '#e7f1f1', '#cfe3e5'],
      line: '#2e6f80',
      near: '#2f7488',
      far: '#8fbcc6',
      glow: '#ffffff',
      accent: '#1f5868',
    },
  ],
  simple: [
    {
      ...night,
      ground: ['#14120e', '#14120e', '#0f0d0a'],
      line: '#d9b566',
      near: '#1f1b14',
      far: '#1a1711',
      glow: '#2c261a',
      accent: '#e6c57d',
    },
    {
      ...paper,
      ground: ['#fdfbf5', '#fbf8ef', '#f6f1e4'],
      line: '#a67c35',
      near: '#efe7d4',
      far: '#f4eddd',
      glow: '#ffffff',
      accent: '#765313',
    },
    {
      ...night,
      ground: ['#1d3a2c', '#183126', '#11251c'],
      line: '#cfd9ae',
      near: '#244838',
      far: '#1f4032',
      glow: '#3a6a51',
      accent: '#dfe5bb',
    },
  ],
} as const satisfies Record<string, readonly [Colouring, Colouring, Colouring]>;

export type LookId = keyof typeof LOOKS;
export const LOOK_IDS = Object.keys(LOOKS) as LookId[];
export const COLOURINGS = 3;
export const colouringOf = (look: LookId, colour: number): Colouring =>
  LOOKS[look][colour] ?? LOOKS[look][0];

/** Where the words may stand, from each edge. The pictures keep this part calm. */
export interface Room {
  side: number;
  top: number;
  bottom: number;
}

/** In a story the phone draws its own things over the top 250 and the bottom 300. */
const ROOM: Record<ShapeId, Room> = {
  story: { side: 104, top: 290, bottom: 330 },
  portrait: { side: 96, top: 100, bottom: 84 },
  square: { side: 92, top: 76, bottom: 64 },
};

/** What a picture takes of it: added, or in a story never less than the phone's own part. */
const TAKES: Partial<Record<LookId, Record<ShapeId, Partial<Room>>>> = {
  mihrab: {
    story: { side: 166, top: 480, bottom: 340 },
    portrait: { side: 150, top: 286, bottom: 104 },
    square: { side: 142, top: 216, bottom: 74 },
  },
  night: {
    story: { top: 400, bottom: 530 },
    portrait: { top: 190, bottom: 296 },
    square: { top: 84, bottom: 216 },
  },
  dawn: {
    story: { bottom: 640 },
    portrait: { bottom: 380 },
    square: { bottom: 262 },
  },
  geometry: {
    story: { side: 150 },
    portrait: { side: 146, top: 156, bottom: 128 },
    square: { side: 136, top: 138, bottom: 114 },
  },
  manuscript: {
    story: { side: 176, top: 330, bottom: 340 },
    portrait: { side: 166, top: 172, bottom: 158 },
    square: { side: 158, top: 156, bottom: 142 },
  },
  garden: {
    story: { side: 124, top: 430, bottom: 400 },
    portrait: { side: 124, top: 210, bottom: 190 },
    square: { side: 130, top: 140, bottom: 126 },
  },
  lanterns: {
    story: { top: 650, bottom: 300 },
    portrait: { top: 414, bottom: 104 },
    square: { top: 318, bottom: 98 },
  },
  tiles: {
    story: { top: 410, bottom: 400 },
    portrait: { top: 232, bottom: 212 },
    square: { top: 184, bottom: 174 },
  },
  medallion: {
    story: { top: 700, bottom: 300 },
    portrait: { top: 476 },
    square: { top: 340 },
  },
  desert: {
    story: { top: 400, bottom: 560 },
    portrait: { top: 180, bottom: 330 },
    square: { top: 84, bottom: 232 },
  },
  sea: {
    story: { top: 420, bottom: 560 },
    portrait: { top: 210, bottom: 320 },
    square: { top: 84, bottom: 222 },
  },
  simple: {
    story: {},
    portrait: { side: 120, top: 130, bottom: 110 },
    square: { side: 116, top: 110, bottom: 96 },
  },
};

export const roomOf = (look: LookId, shape: ShapeId): Room => ({
  ...ROOM[shape],
  ...TAKES[look]?.[shape],
});
