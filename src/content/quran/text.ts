import { SURAH_FILES } from './files';
import lists from './lists.json';

// The Quran text and its lists, all inside the app (P6-01). The Arabic is Tanzil's Uthmani text, the website's files byte
// for byte (src/__tests__/quran-text-test.ts): never edit, trim or normalise it (CLAUDE.md rule 2).

/** One file of assets/quran/uthmani (web `utils/quranData.ts`). */
export interface TanzilSurah {
  notice: string;
  source: string;
  surah: number;
  name: string;
  /** Number of the first āyah across the mushaf, 1 to 6236. */
  start: number;
  /** Absent for al-Fātiḥah (there it is āyah 1) and at-Tawbah. */
  bismillah?: string;
  ayahs: string[];
}

export interface Surah {
  number: number;
  ayahs: number;
  arabic: string;
  name: string;
  nameBn: string;
  /** English meaning of the name. No Bangla one until its source is decided (O27). */
  meaning: string;
  place: 'makkah' | 'madinah';
}

export interface AyahSpot {
  surah: number;
  /** 1-based in the surah. */
  ayah: number;
}

export const SURAHS = lists.surahs as readonly Surah[];
const spots = (pairs: number[][]): readonly AyahSpot[] =>
  pairs.map(([surah, ayah]) => ({ surah, ayah }));
/** Where each of the 30 juz begins. */
export const JUZ_STARTS = spots(lists.juz);
/** Where each of the 604 pages of the Madinah mushaf begins. */
export const PAGE_STARTS = spots(lists.pages);

export const TANZIL_URL = 'https://tanzil.net';

export function getSurah(number: number): Surah | undefined {
  return SURAHS[number - 1];
}

export function loadSurah(number: number): TanzilSurah {
  const load = SURAH_FILES[number - 1];
  if (!load) throw new Error(`No surah ${number}`);
  return load();
}

/** The juz an āyah is in (web `juzOf`). */
export function juzOf(surah: number, ayah: number): number {
  let juz = 1;
  for (const [i, s] of JUZ_STARTS.entries()) {
    if (surah > s.surah || (surah === s.surah && ayah >= s.ayah)) juz = i + 1;
    else break;
  }
  return juz;
}
