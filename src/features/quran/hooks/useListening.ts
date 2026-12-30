import * as Crypto from 'expo-crypto';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { counterDay } from '@/lib/days';
import { i18n, type Lang } from '@/lib/i18n';
import { useCacheOwner } from '@/lib/query';
import { openSound } from '@/platform/recitation';
import { queueAccount } from '@/sync/appOutbox';
import { useToast } from '@/ui/Overlays';

import { recitationOf } from '../api/recitation';
import {
  clearListenPlace,
  getLastSurah,
  getListenCounts,
  getListenPlace,
  getReciter,
  getSpeed,
  saveListenPlace,
  useListenPrefs,
} from '../listenPrefs';
import { createListening, type Listening } from '../logic/listening';
import { nameOf } from '../logic/names';
import { reciterName } from '../logic/reciters';
import { readAyat } from '../readAyat';
import { quranWrites } from '../writesStore';

const failed = (e: unknown) =>
  console.error('Quran listening was not queued', e instanceof Error ? e.name : 'unknown');

function begin(owner: string | null, onSent: (n: number) => void): Listening {
  return createListening(
    {
      owner,
      account: queueAccount,
      today: () => counterDay(new Date()),
      now: () => Date.now(),
      newId: () => Crypto.randomUUID(),
      countsAsAyat: getListenCounts,
      speed: getSpeed,
      names: (surah, reciter) => ({
        title: nameOf(surah, i18n.language as Lang),
        artist: reciterName(reciter),
      }),
      recitation: recitationOf,
      open: openSound,
      place: { get: getListenPlace, save: saveListenPlace, clear: clearListenPlace },
      readAyat: (vars, day) => void readAyat(vars, day).catch(failed),
      saveSession: (body) => void quranWrites().saveSession(body).catch(failed),
      onSent,
    },
    { surah: getLastSurah(), reciter: getReciter() }
  );
}

/** This visit to the Listen page, for the account that is signed in. Another account begins a visit of its own. */
export function useListening() {
  const { t } = useTranslation();
  const { show } = useToast();
  const owner = useCacheOwner();
  const sent = (count: number) => {
    // Nobody sees it with the screen off.
    if (AppState.currentState === 'active') show(t('quranAudioPlayer.ayahLogged', { count }));
  };
  const [made, setMade] = useState(() => ({ owner, listening: begin(owner, sent) }));
  if (made.owner !== owner) setMade({ owner, listening: begin(owner, sent) });
  const { listening } = made;

  useEffect(() => {
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') listening.flush();
    });
    return () => {
      app.remove();
      listening.leave();
    };
  }, [listening]);

  // Chosen here, or on another device.
  const { reciter, speed } = useListenPrefs();
  useEffect(() => listening.setReciter(reciter), [listening, reciter]);
  useEffect(() => listening.setSpeed(speed), [listening, speed]);

  const state = useSyncExternalStore(listening.subscribe, listening.get);
  return { listening, state };
}
