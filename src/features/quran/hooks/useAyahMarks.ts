import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCacheOwner } from '@/lib/query';
import { useToast } from '@/ui/Overlays';

import { noteOpKey, SAVED_MAX } from '../logic/writes';
import { quranWrites, type Dropped } from '../writesStore';
import { useQuranNotes } from './useQuranNotes';
import { useQuranSummary, useQuranWrites } from './useQuranSummary';

const markKey = (surah: number, ayah: number) => `${surah}:${ayah}`;

/** Which āyāt are saved or have a note, and the way to save one (web `useAyahActions`). A guest's first save asks to sign in. */
export function useAyahMarks() {
  const { t } = useTranslation();
  const { show } = useToast();
  const router = useRouter();
  const signedIn = useCacheOwner() !== null;
  const { data } = useQuranSummary();
  const { byAyah } = useQuranNotes();
  const bookmarks = data?.bookmarks;
  const saved = useMemo(
    () => new Set((bookmarks ?? []).map((b) => markKey(b.surah, b.ayah))),
    [bookmarks]
  );
  const full = saved.size >= SAVED_MAX;

  const save = useCallback(
    (surah: number, ayah: number, on: boolean) => {
      if (!signedIn) return router.push('/sign-in');
      if (on && full) return show(t('quranBookmarks.limitReached'), 'warning');
      quranWrites()
        .setBookmark({ surah, ayah, saved: on })
        .catch(() => show(t('app.signOut.refused'), 'warning'));
    },
    [signedIn, full, router, show, t]
  );
  return {
    signedIn,
    save,
    isSaved: (surah: number, ayah: number) => saved.has(markKey(surah, ayah)),
    isNoted: (surah: number, ayah: number) => byAyah.has(noteOpKey({ surah, ayah })),
  };
}

const MESSAGE: Record<Dropped, string> = {
  savedFull: 'quranBookmarks.limitReached',
  notesFull: 'app.quran.notesFull',
  note: 'app.quran.noteKept',
  other: 'app.signOut.refused',
};

/** Tells the person, once, that something they did earlier did not go through. */
export function useDroppedNotice(): void {
  const { t } = useTranslation();
  const { show } = useToast();
  const { dropped } = useQuranWrites();
  useEffect(() => {
    if (dropped === 0) return;
    const what = quranWrites().takeDropped();
    if (what) show(t(MESSAGE[what]), 'warning');
  }, [dropped, show, t]);
}
