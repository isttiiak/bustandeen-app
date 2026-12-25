import { api } from '@/lib/api';

import type { QuranNote } from '../types';

/** The account's notes on āyāt, newest first. A note the server could not open says so: it must not look empty. */
export async function fetchQuranNotes(uid: string): Promise<QuranNote[]> {
  const res = await api.request<{ notes?: QuranNote[] }>('/quran/notes', { asUid: uid });
  return (res?.notes ?? []).map(({ surah, ayah, text, writtenAt, unreadable }) => ({
    surah,
    ayah,
    text: text ?? '',
    writtenAt,
    ...(unreadable ? { unreadable } : {}),
  }));
}
