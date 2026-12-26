import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { QURAN_DUAS, type QuranDua } from '@/content/quran/special';
import { useCacheOwner } from '@/lib/query';
import { useToast } from '@/ui/Overlays';

import { GUEST_SUMMARY } from '../logic/khatam';
import { SAVED_MAX, summaryAsShown } from '../logic/writes';
import { quranWrites } from '../writesStore';
import { useQuranSummary, useQuranWrites } from './useQuranSummary';

/** The duas a person saved, in the order they were saved, and the way to save one (web `useToggleDuaBookmark`). A guest's
 *  first save asks to sign in. */
export function useSavedDuas() {
  const { t } = useTranslation();
  const { show } = useToast();
  const router = useRouter();
  const owner = useCacheOwner();
  const signedIn = owner !== null;
  const { data, isError, refetch } = useQuranSummary();
  const writes = useQuranWrites();
  // Before the account's numbers ever loaded, what is saved on this phone still shows (a dua has no day).
  const ops = writes.owner === owner ? writes.ops : undefined;
  const ids = useMemo(
    () => (data ?? summaryAsShown(GUEST_SUMMARY, '', ops ?? [])).profile.savedDuas,
    [data, ops]
  );
  const full = (ids?.length ?? 0) >= SAVED_MAX;
  const duas = useMemo(
    () =>
      (ids ?? [])
        .map((id) => QURAN_DUAS.find((d) => d.id === id))
        .filter((d): d is QuranDua => d !== undefined),
    [ids]
  );

  const save = useCallback(
    (duaId: string, on: boolean) => {
      if (!signedIn) return router.push('/sign-in');
      if (on && full) return show(t('quranBookmarks.limitReached'), 'warning');
      quranWrites()
        .setDuaBookmark({ duaId, saved: on })
        .catch(() => show(t('app.signOut.refused'), 'warning'));
    },
    [signedIn, full, router, show, t]
  );
  return {
    duas,
    /** Signed in and nothing known yet, not even an older copy. */
    unknown: signedIn && !data,
    isError,
    refetch,
    isSaved: (duaId: string) => ids?.includes(duaId) ?? false,
    save,
  };
}
