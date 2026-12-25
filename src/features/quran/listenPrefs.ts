import { useSyncExternalStore } from 'react';

import { getSurah } from '@/content/quran/text';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

import { RECITERS, type ReciterId } from './logic/reciters';

// How the person listens, and where they stopped (web `utils/quranPrefs.ts` and `utils/listenResume.ts`), under the website's
// keys. Its volume is not used: a phone has buttons for that.

export const RECITATION_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5] as const;

const reciterAt = (key: string): ReciterId => {
  const saved = prefStore.getString(key);
  return RECITERS.find((r) => r.id === saved)?.id ?? 'dossari';
};
export const getReciter = () => reciterAt(PREF_KEYS.quranReciter);
export const setReciter = (id: ReciterId) => prefStore.setString(PREF_KEYS.quranReciter, id);

/** The reader has a reciter of its own: one voice to listen to, another to read with (web). */
export const getAyahReciter = () => reciterAt(PREF_KEYS.quranAyahReciter);
export const setAyahReciter = (id: ReciterId) =>
  prefStore.setString(PREF_KEYS.quranAyahReciter, id);

/** Off by default: a tap recites one āyah. */
export const getAutoPlay = () => prefStore.getString(PREF_KEYS.quranAutoPlay) === '1';
export const setAutoPlay = (on: boolean) =>
  prefStore.setString(PREF_KEYS.quranAutoPlay, on ? '1' : '0');
/** With auto-play: open the next āyah when one ends. On by default. */
export const getAutoNext = () => prefStore.getString(PREF_KEYS.quranAutoNext) !== '0';
export const setAutoNext = (on: boolean) =>
  prefStore.setString(PREF_KEYS.quranAutoNext, on ? '1' : '0');

export function useRecitePrefs(): { reciter: ReciterId; autoPlay: boolean; autoNext: boolean } {
  return {
    reciter: useSyncExternalStore(subscribePrefs, getAyahReciter),
    autoPlay: useSyncExternalStore(subscribePrefs, getAutoPlay),
    autoNext: useSyncExternalStore(subscribePrefs, getAutoNext),
  };
}

export function getSpeed(): number {
  const saved = Number(prefStore.getString(PREF_KEYS.quranSpeed));
  return RECITATION_SPEEDS.find((s) => s === saved) ?? 1;
}
export const setSpeed = (speed: number) => prefStore.setString(PREF_KEYS.quranSpeed, String(speed));

export const getListenCounts = () => prefStore.getString(PREF_KEYS.quranListenCounts) !== '0';
export const setListenCounts = (on: boolean) =>
  prefStore.setString(PREF_KEYS.quranListenCounts, on ? '1' : '0');

export function getLastSurah(): number {
  const saved = Number(prefStore.getString(PREF_KEYS.quranLastSurah));
  return getSurah(saved) ? saved : 1;
}
export const setLastSurah = (surah: number) =>
  prefStore.setString(PREF_KEYS.quranLastSurah, String(surah));

export function useListenPrefs(): { reciter: ReciterId; speed: number; counts: boolean } {
  return {
    reciter: useSyncExternalStore(subscribePrefs, getReciter),
    speed: useSyncExternalStore(subscribePrefs, getSpeed),
    counts: useSyncExternalStore(subscribePrefs, getListenCounts),
  };
}

/** Less than this into a surah is not worth a question. */
export const LISTEN_RESUME_MIN_SEC = 5;
/** The most recent surahs only. */
const MAX_PLACES = 30;

interface Stopped {
  /** Reciter: each recites at their own pace, so the place is offered again only for the same one. */
  r: string;
  /** Seconds heard. */
  t: number;
  /** Saved at (ms). */
  at: number;
}

function places(): Record<string, Stopped> {
  try {
    const v: unknown = JSON.parse(prefStore.getString(PREF_KEYS.quranListenPos) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Stopped>) : {};
  } catch {
    return {};
  }
}

const keep = (all: Record<string, Stopped>) =>
  prefStore.setString(
    PREF_KEYS.quranListenPos,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(all)
          .sort(([, a], [, b]) => b.at - a.at)
          .slice(0, MAX_PLACES)
      )
    )
  );

/** The second this surah was stopped at with this reciter, or null. */
export function getListenPlace(surah: number, reciter: ReciterId): number | null {
  const p = places()[String(surah)];
  return p && p.r === reciter && Number.isFinite(p.t) && p.t >= LISTEN_RESUME_MIN_SEC ? p.t : null;
}

export function saveListenPlace(surah: number, reciter: ReciterId, sec: number, now: number): void {
  if (!Number.isFinite(sec) || sec < LISTEN_RESUME_MIN_SEC) return;
  keep({ ...places(), [String(surah)]: { r: reciter, t: Math.round(sec * 10) / 10, at: now } });
}

export function clearListenPlace(surah: number): void {
  const { [String(surah)]: gone, ...rest } = places();
  if (gone) keep(rest);
}
