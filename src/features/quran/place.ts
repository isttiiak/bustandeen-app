import { useMemo, useSyncExternalStore } from 'react';

import { getSurah, type AyahSpot } from '@/content/quran/text';
import { PREF_KEYS, prefStore, subscribePrefs } from '@/lib/prefs';

// Where the person stopped (web `utils/quranLastRead.ts` and `utils/quranReaderResume.ts`), under the website's keys and in
// its format. The last place read follows the account (settings sync); the place in each surah
// is also sent to the account (`hooks/useSavedPlaces.ts`), whose copy wins. Both leave the phone with the account (`forgetAccountPrefs`).

/** A place that exists: the surah has this āyah. */
function isPlace(v: unknown): v is AyahSpot {
  const { surah, ayah } = (v ?? {}) as Partial<AyahSpot>;
  if (!Number.isInteger(surah) || !Number.isInteger(ayah)) return false;
  return (ayah as number) >= 1 && (ayah as number) <= (getSurah(surah as number)?.ayahs ?? 0);
}

function parse(raw: string | undefined): unknown {
  try {
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function parsePlace(raw: string | undefined): AyahSpot | null {
  const v = parse(raw);
  return isPlace(v) ? { surah: v.surah, ayah: v.ayah } : null;
}

const readLast = () => prefStore.getString(PREF_KEYS.quranLast);

/** The last place read, in any surah; null when there is none, or it is not a real place. */
export const getLastRead = (): AyahSpot | null => parsePlace(readLast());

export function setLastRead({ surah, ayah }: AyahSpot): void {
  prefStore.setString(PREF_KEYS.quranLast, JSON.stringify({ surah, ayah }));
}

export function useLastRead(): AyahSpot | null {
  const raw = useSyncExternalStore(subscribePrefs, readLast);
  return useMemo(() => parsePlace(raw), [raw]);
}

function readMap(key: string): Record<string, unknown> {
  const v = parse(prefStore.getString(key));
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

const saveMap = (key: string, map: Record<string, unknown>) =>
  prefStore.setString(key, JSON.stringify(map));

/** Where this surah was left; null at its start, where there is nothing to go on from. `account` is the account's copy:
 *  this phone's counts only when the account has none. */
export function getResume(surah: number, account = 0): number | null {
  const ayah = account > 0 ? account : readMap(PREF_KEYS.quranPos)[String(surah)];
  return isPlace({ surah, ayah }) && (ayah as number) > 1 ? (ayah as number) : null;
}

/** The stretch this phone's copy of the place had covered, [first, furthest] āyah. */
export function getReach(surah: number): number[] | undefined {
  const reach = readMap(PREF_KEYS.quranReach)[String(surah)];
  return Array.isArray(reach) && reach.length === 2 && reach.every(Number.isInteger)
    ? (reach as number[])
    : undefined;
}

export function saveResume({ surah, ayah }: AyahSpot, reach?: readonly number[]): void {
  const key = String(surah);
  saveMap(PREF_KEYS.quranPos, { ...readMap(PREF_KEYS.quranPos), [key]: ayah });
  const { [key]: old, ...rest } = readMap(PREF_KEYS.quranReach);
  if (reach || old !== undefined) {
    saveMap(PREF_KEYS.quranReach, reach ? { ...rest, [key]: reach } : rest);
  }
}

/** The surah was left from its end, or is started over. */
export function clearResume(surah: number): void {
  for (const pref of [PREF_KEYS.quranPos, PREF_KEYS.quranReach]) {
    const { [String(surah)]: gone, ...rest } = readMap(pref);
    if (gone !== undefined) saveMap(pref, rest);
  }
}
