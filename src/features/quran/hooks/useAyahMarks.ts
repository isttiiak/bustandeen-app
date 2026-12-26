import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCacheOwner } from '@/lib/query';
import { useToast } from '@/ui/Overlays';

import { GUEST_SUMMARY } from '../logic/khatam';
import { noteOpKey, SAVED_MAX, summaryAsShown } from '../logic/writes';
import { quranWrites, type Dropped } from '../writesStore';
import { useQuranNotes } from './useQuranNotes';
import { useQuranSummary, useQuranWrites } from './useQuranSummary';

const markKey = (surah: number, ayah: number) => `${surah}:${ayah}`;

/** Which āyāt are saved or have a note, and the way to save one (web `useAyahActions`). A guest's first save asks to sign in. */
export function useAyahMarks() {
  const { t } = useTranslation();
  const { show } = useToast();
  const router = useRouter();
  const owner = useCacheOwner();
  const signedIn = owner !== null;
  const { data } = useQuranSummary();
  const writes = useQuranWrites();
  // Before the account's numbers ever loaded, what is saved on this phone still shows its mark (as with the duas).
  const ops = writes.owner === owner ? writes.ops : undefined;
  const { byAyah } = useQuranNotes();
  const saved = useMemo(
    () =>
      new Set(
        (data ?? summaryAsShown(GUEST_SUMMARY, '', ops ?? [])).bookmarks.map((b) =>
          markKey(b.surah, b.ayah)
        )
      ),
    [data, ops]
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
