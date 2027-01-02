import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import type { OpenAt } from './screens/SurahListScreen';

/** The ways between the Quran screens. The reader's address is the website's (`/quran/read/2?start=142`). */
export function useQuranNav() {
  const router = useRouter();
  return useMemo(
    () => ({
      /** Opened from a link there is nothing behind: the Quran tab is. */
      back: () => (router.canGoBack() ? router.back() : router.replace('/quran')),
      surahs: () => router.push('/quran/surahs'),
      saved: () => router.push('/quran/saved'),
      /** Special surahs, āyah bundles and duas; at the duas from the empty list of saved ones. */
      special: () => router.push('/quran/special'),
      duas: () => router.push({ pathname: '/quran/special', params: { part: 'duas' } }),
      hifz: () => router.push('/quran/hifz'),
      listen: () => router.push('/quran/listen'),
      share: (surah: number, ayah: number) =>
        router.push({
          pathname: '/quran/share',
          params: { surah: String(surah), ayah: String(ayah) },
        }),
      khatam: () => router.push('/quran/khatam'),
      readKhatam: () => router.push('/quran/khatam-read'),
      open: ({ surah, ayah, dua }: OpenAt) =>
        router.push({
          pathname: '/quran/read/[surah]',
          params: {
            surah: String(surah),
            ...(ayah ? { start: String(ayah) } : {}),
            ...(dua ? { dua } : {}),
          },
        }),
    }),
    [router]
  );
}

const WHOLE = /^\d+$/;

/** What an address asks for. A surah that does not exist is said so by the reader; a wrong start is left out. */
export function spotFrom(params: { surah?: string; start?: string; dua?: string }): OpenAt {
  const { surah = '', start = '', dua } = params;
  return {
    surah: WHOLE.test(surah) ? Number(surah) : 0,
    ...(WHOLE.test(start) ? { ayah: Number(start) } : {}),
    ...(dua ? { dua } : {}),
  };
}
