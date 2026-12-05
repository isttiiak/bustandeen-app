import { api } from '@/lib/api';

/** The active national moon-sighting records (public, the same for everyone): each phone applies its own
 *  country's on the device, so nothing about the person is sent. Null when the answer has no list. */
export async function fetchMoonSighting(): Promise<unknown[] | null> {
  const res = await api.request<{ records?: unknown }>('/calendar/moon-sighting', { auth: 'none' });
  return Array.isArray(res?.records) ? (res.records as unknown[]) : null;
}
