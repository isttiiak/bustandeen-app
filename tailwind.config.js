// Colour names map to CSS variables that ThemeProvider sets from src/theme/tokens.ts (the
// source of truth, equal to the web's --c-* values). No colour value lives in this file.
const channel = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const names = [
  'void',
  'void-deep',
  'deep',
  'surface',
  'border',
  'edge',
  'hero',
  'emerald',
  'emerald-dim',
  'gold',
  'gold-dim',
  'warm',
  'warm-dim',
  'info',
  'info-dim',
  'pink',
  'pink-dim',
  'ink',
  'shade',
  'danger-soft',
  'danger',
  'data-good',
  'data-mid',
  'data-low',
  'data-none',
  'reader-from',
  'reader-via',
  'reader-to',
  'reader-text',
  'reader-soft',
  'reader-note',
  'on-color',
  'hero-ink',
  'hero-gold',
  'hero-danger',
  'hero-pink',
  'hero-good',
];

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: Object.fromEntries(names.map((n) => [n, channel(n)])),
      fontFamily: {
        display: ['El Messiri'],
        body: ['Plus Jakarta Sans'],
        bangla: ['Noto Sans Bengali'],
      },
      borderRadius: { card: '20px', control: '12px' },
      // NativeWind's rem is 14, so `h-12` is 42 dp, not 48. Tap targets use `tap` (48 dp, doc 06
      // section 4): `min-h-tap`, `h-tap w-tap`, `min-w-tap`. A test rejects `h-12`/`min-h-12`.
      spacing: { tap: '48px' },
    },
  },
};
