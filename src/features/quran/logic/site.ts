// The website's Quran pages, opened from the Quran tab until the app has its own reader (BETA-01, D45). Fixed
// addresses: nothing about the person or their day may be added to them (CLAUDE.md rule 6, doc 05).

export const QURAN_SITE = {
  read: 'https://bustandeen.com/quran/read',
  listen: 'https://bustandeen.com/quran/listen',
  goal: 'https://bustandeen.com/quran',
  khatam: 'https://bustandeen.com/quran/khatam',
  hifz: 'https://bustandeen.com/quran/hifz',
} as const;

export type QuranPage = keyof typeof QURAN_SITE;
