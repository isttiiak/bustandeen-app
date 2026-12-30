import * as Crypto from 'expo-crypto';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { AyahSpot } from '@/content/quran/text';
import { counterDay } from '@/lib/days';
import { useCacheOwner } from '@/lib/query';
import { queueAccount } from '@/sync/appOutbox';
import { haptic } from '@/ui/haptics';

import { createReadingCount, type ReadingCount } from '../logic/readingCount';
import { wordsOf } from '../logic/readerText';
import { readAyat } from '../readAyat';
import { quranWrites } from '../writesStore';
import { useQuranSummary } from './useQuranSummary';

const failed = (e: unknown) =>
  console.error('Quran reading was not queued', e instanceof Error ? e.name : 'unknown');

function begin(owner: string | null, khatam: boolean): ReadingCount {
  return createReadingCount({
    khatam,
    owner,
    account: queueAccount,
    today: () => counterDay(new Date()),
    now: () => Date.now(),
    newId: () => Crypto.randomUUID(),
    readAyat: (vars, day) => void readAyat(vars, day).catch(failed),
    saveSession: (body) => void quranWrites().saveSession(body).catch(failed),
    // "A target was reached" (docs/06-UI-DESIGN.md section 7).
    onGoal: () => haptic('medium'),
  });
}

/** Another screen over this one is as good as another app: nobody reads. */
function useInFront(count: ReadingCount): void {
  const focused = useIsFocused();
  useEffect(() => {
    const look = () => count.setInFront(focused && AppState.currentState === 'active');
    look();
    const app = AppState.addEventListener('change', look);
    return () => app.remove();
  }, [count, focused]);
}

function opened(owner: string | null, spot: AyahSpot, khatam: boolean): ReadingCount {
  const count = begin(owner, khatam);
  count.open(spot);
  return count;
}

/** Time spent on a note outside the reader (Saved): it is time with the Quran too (web `SavedNotes`). */
export function useWritingTime(spot: AyahSpot | null): { touch: () => void } {
  const owner = useCacheOwner();
  const [made, setMade] = useState(() => ({ owner, count: begin(owner, false) }));
  if (made.owner !== owner) setMade({ owner, count: begin(owner, false) });
  const { count } = made;
  useInFront(count);
  useEffect(() => {
    if (!spot) return;
    count.write(spot);
    const stop = count.start();
    return () => {
      stop();
      count.write(null);
    };
  }, [count, spot]);
  return count;
}

/** Counts this visit to the reader for the account that is signed in. Another account begins a count of its own. */
export function useReadingCount(place: AyahSpot, khatam = false): ReadingCount {
  const owner = useCacheOwner();
  const [made, setMade] = useState(() => ({ owner, count: opened(owner, place, khatam) }));
  if (made.owner !== owner) setMade({ owner, count: opened(owner, place, khatam) });
  const { count } = made;

  const { data } = useQuranSummary();
  const ayat = data?.todayAyat;
  const goal = data?.profile.dailyGoalAyat;
  const currentAyah = data?.profile.currentAyah;
  const ahead = data?.khatamAhead;
  useEffect(() => {
    count.setNumbers(
      ayat === undefined || goal === undefined
        ? null
        : {
            ayat,
            goal,
            ...(currentAyah !== undefined && { khatam: { currentAyah, ahead: ahead ?? [] } }),
          }
    );
  }, [count, ayat, goal, currentAyah, ahead]);

  const { surah, ayah } = place;
  useEffect(() => count.look({ surah, ayah }, wordsOf({ surah, ayah })), [count, surah, ayah]);

  useEffect(() => count.start(), [count]);

  useInFront(count);
  return count;
}
