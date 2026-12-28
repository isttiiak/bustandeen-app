import { useIsFocused } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { getSurah, type AyahSpot } from '@/content/quran/text';
import { i18n, type Lang } from '@/lib/i18n';
import { openSound } from '@/platform/recitation';
import { useToast } from '@/ui/Overlays';

import { recitationOf } from '../api/recitation';
import { getAutoNext, getAutoPlay, getAyahReciter, getSpeed, useListenPrefs } from '../listenPrefs';
import { createAyahRecitation, type Reciting } from '../logic/ayahRecitation';
import { nameOf } from '../logic/names';
import { reciterName } from '../logic/reciters';
import type { ReaderView } from '../store';

export interface Recitation {
  reciting: Reciting | null;
  /** Recites this āyah, or stops it if it is the one being recited. */
  onRecite: (surah: number, ayah: number) => void;
  toggle: () => void;
  stop: () => void;
}

interface Host {
  view: ReaderView;
  /** One āyah: on to the next one. */
  onNext: () => void;
  /** List and Page: heard to its end, and the recitation goes on. */
  onHeard: (spot: AyahSpot) => void;
  onFailed: () => void;
  /** The reading clock goes on with the recitation, also with the phone locked. */
  recited: (playing: boolean) => void;
}

/** The recitation of one visit to the reader, and what it goes on to. */
function begin() {
  let host: Host | null = null;
  /** One āyah: begun by a tap and not stopped since, so with auto-play each āyah that is opened is recited. */
  let running = false;

  const player = createAyahRecitation({
    reciter: getAyahReciter,
    speed: getSpeed,
    names: (surah, reciter) => ({
      title: nameOf(surah, i18n.language as Lang),
      artist: reciterName(reciter),
    }),
    recitation: recitationOf,
    open: openSound,
    // The settings are read at this moment: a change holds for the very next āyah.
    next: (heard) => {
      const more = heard.ayah < (getSurah(heard.surah)?.ayahs ?? 0);
      if (!host || !getAutoPlay() || !more) {
        running = false;
        return null;
      }
      // One āyah: the reader stays; the next āyah is recited when it is opened. List and Page open no āyah, so there the
      // setting would only stop the recitation after one.
      if (host.view === 'one' && !getAutoNext()) return null;
      if (host.view === 'one') host.onNext();
      else host.onHeard(heard);
      return { surah: heard.surah, ayah: heard.ayah + 1 };
    },
    onPlaying: (playing) => host?.recited(playing),
    onFailed: () => {
      running = false;
      host?.onFailed();
    },
  });
  const isOn = (surah: number, ayah: number) => {
    const now = player.get();
    return now?.surah === surah && now.ayah === ayah;
  };
  const stop = () => {
    running = false;
    player.stop();
  };

  return {
    get: player.get,
    subscribe: player.subscribe,
    toggle: player.toggle,
    setSpeed: player.setSpeed,
    setHost: (next: Host) => void (host = next),
    stop,
    /** Recites this āyah, or stops it if it is the one being recited. */
    press(surah: number, ayah: number): void {
      if (isOn(surah, ayah)) return stop();
      running = true;
      player.recite({ surah, ayah });
    },
    /** One āyah: this one is on screen now. */
    opened(surah: number, ayah: number): void {
      if (isOn(surah, ayah)) return;
      if (running && getAutoPlay()) player.recite({ surah, ayah });
      else stop();
    },
  };
}

/**
 * Reciting in the reader (web `useReaderAudio` and `useScrollAudio`). By default a tap recites one āyah. With "Auto-play āyāt":
 * in One āyah every āyah that comes on screen is recited until the person stops it, and "Move to the next āyah" opens the next
 * one by itself; List and Page go on down to the end of the surah, whatever that second setting says (the website's List needs
 * both, and its Page stops after one āyah; the owner's phone tests asked for it to go on, 2026-12-28 and 2026-12-29).
 */
export function useRecitation({
  view,
  place,
  onNext,
  onHeard,
  recited,
}: Omit<Host, 'onFailed'> & { place: AyahSpot }): Recitation {
  const { t } = useTranslation();
  const { show } = useToast();
  const [run] = useState(begin);
  const reciting = useSyncExternalStore(run.subscribe, run.get);
  useEffect(() => {
    run.setHost({
      view,
      onNext,
      onHeard,
      recited,
      onFailed: () => show(t('app.quran.listenFailed'), 'warning'),
    });
  });

  const { surah, ayah } = place;
  useEffect(() => {
    if (view === 'one') run.opened(surah, ayah);
  }, [run, view, surah, ayah]);

  // Another view, another screen on top, or leaving the reader: the sound does not follow.
  const focused = useIsFocused();
  useEffect(() => run.stop, [run, view, focused]);

  const { speed } = useListenPrefs();
  useEffect(() => {
    run.setSpeed(speed);
  }, [run, speed]);

  return { reciting, onRecite: run.press, toggle: run.toggle, stop: run.stop };
}
