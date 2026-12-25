import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { AyahSpot } from '@/content/quran/text';
import { useCacheOwner } from '@/lib/query';

import { clearResume, getReach, getResume, saveResume, setLastRead } from '../place';
import { quranWrites } from '../writesStore';
import { useQuranSummary, useQuranWrites } from './useQuranSummary';

/** The question "Continue reading?" does not wait longer than this for the account's own copy. */
export const PLACES_WAIT_MS = 1500;

/** Where a surah was left, and the stretch that reading had covered. */
export interface LeftAt {
  ayah: number;
  reach?: readonly number[];
}

/** The person has come to this āyah: on this phone at once, and for the account when it is sent. Without a `reach` the
 *  surah has been read to its end, and keeps no place to come back to. */
export function savePlace(spot: AyahSpot, reach?: readonly [number, number]): void {
  setLastRead(spot);
  if (!reach) return;
  saveResume(spot, reach);
  void quranWrites().setResume({ ...spot, reach });
}

/** The surah was left from its end, or is started over: it has no place to come back to. */
export function forgetPlace(surah: number): void {
  clearResume(surah);
  void quranWrites().setResume({ surah, ayah: 0 });
}

/**
 * Where each surah was left, on any device. The account's copy wins over the phone's (web `useReaderText`), so `ready`
 * waits for it, but not for long. Also sends the last place when the reader or the app is left.
 */
export function useSavedPlaces(): { ready: boolean; leftAt: (surah: number) => LeftAt | null } {
  const owner = useCacheOwner();
  const { data, isFetching } = useQuranSummary();
  const writes = useQuranWrites();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), PLACES_WAIT_MS);
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') quranWrites().sendNow();
    });
    return () => {
      clearTimeout(timer);
      app.remove();
      quranWrites().sendNow();
    };
  }, []);
  return {
    ready: owner === null || waited || (writes.ready && !isFetching),
    leftAt: (surah) => {
      const key = String(surah);
      const account = data?.profile.readerPos[key] ?? 0;
      const ayah = getResume(surah, account);
      const reach = account > 0 ? data?.profile.readerReach?.[key] : getReach(surah);
      return ayah === null ? null : { ayah, ...(reach ? { reach } : {}) };
    },
  };
}
