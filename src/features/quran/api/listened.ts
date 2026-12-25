import { api } from '@/lib/api';

export interface ListenedSession {
  id: string;
  sec: number;
}

/** The day's listening sessions (`GET /api/quran/sessions?date=`). `day` is the counter day. */
export async function fetchListened(uid: string, day: string): Promise<ListenedSession[]> {
  const res = await api.request<{
    sessions?: { id?: string; source?: string; activeDurationSec?: number }[];
  }>('/quran/sessions', { query: { date: day }, asUid: uid });
  return (res?.sessions ?? [])
    .filter((s) => s.source === 'listen')
    .map((s, i) => ({ id: s.id ?? String(i), sec: s.activeDurationSec ?? 0 }));
}
