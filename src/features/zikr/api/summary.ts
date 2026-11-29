import { api } from '@/lib/api';

/** Today's counts per zikr on the server, read leniently. Null when the answer has none. */
export async function fetchToday(
  uid: string,
  today: string,
  timezoneOffset: number
): Promise<Record<string, number> | null> {
  const res = await api.request<{ today?: { perType?: unknown } }>('/zikr/summary', {
    query: { today, timezoneOffset },
    asUid: uid,
  });
  return readPerType(res?.today?.perType);
}

export function readPerType(value: unknown): Record<string, number> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return Object.fromEntries(
    Object.entries(value).filter(
      (e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])
    )
  );
}
