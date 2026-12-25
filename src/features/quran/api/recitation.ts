import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/errors';
import { KEEP_MS, NO_OWNER, ownedKey, queryClient } from '@/lib/query';

import type { ReciterId } from '../logic/reciters';

/** One surah's recording at Quran Foundation (D49). Its length comes from the player: the server's `durationMs` is cut to whole
 *  seconds and can end before the last āyah does. */
export interface Recitation {
  url: string;
  /** `[ayah, fromMs, toMs]`; empty when the recording has no times. */
  ayat: readonly (readonly [number, number, number])[];
}

/** The hosts written down in docs/05-SECURITY-PRIVACY.md: the phone fetches sound from nowhere else. */
const AUDIO_HOST =
  /^https:\/\/(?:[a-z0-9-]+\.)*quranicaudio\.com\/|^https:\/\/audio\.qurancdn\.com\//;

const isTime = (v: unknown): v is [number, number, number] =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));

/** Where the recording is (`GET /api/quran/recitation`, WEB-07). Guests listen too, so no account goes with it. */
export async function fetchRecitation(reciter: ReciterId, surah: number): Promise<Recitation> {
  const res = await api.request<{ url?: unknown; ayat?: unknown }>('/quran/recitation', {
    query: { reciter, surah },
    auth: 'none',
  });
  const url = res?.url;
  if (typeof url !== 'string' || !(AUDIO_HOST.test(url) || (__DEV__ && isLocal(url)))) {
    throw new ApiError({ kind: 'decode' });
  }
  const times = res.ayat;
  return { url, ayat: Array.isArray(times) && times.every(isTime) ? times : [] };
}

/** Development only: sounds from this computer (`e2e/`). */
const isLocal = (url: string) => /^http:\/\/(?:10\.0\.2\.2|localhost):\d+\//.test(url);

/** The same, asked at most once a day while the app is open; kept in memory only. */
export function recitationOf(reciter: ReciterId, surah: number): Promise<Recitation> {
  return queryClient().fetchQuery({
    queryKey: ownedKey(NO_OWNER, 'recitation', reciter, surah),
    queryFn: () => fetchRecitation(reciter, surah),
    staleTime: KEEP_MS,
    retry: false,
    // Offline it fails at once, so the page can say so, instead of waiting for a connection.
    networkMode: 'always',
  });
}
