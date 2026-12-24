import { api } from '@/lib/api';
import { ApiError } from '@/lib/api/errors';
import { PREF_KEYS } from '@/lib/prefs';
import { MAX_VALUE, type PrefEntry, type PrefsMap } from '@/sync/prefsSync';

let inFlight: { uid: string; run: Promise<PrefsMap> } | null = null;

/** The account's synced settings (`GET /user/prefs`), an entry of another shape left out. Callers at the same moment
 *  share one request. */
export function fetchPrefs(uid: string): Promise<PrefsMap> {
  if (inFlight?.uid === uid) return inFlight.run;
  const mine = { uid, run: read(uid) };
  inFlight = mine;
  const done = () => {
    if (inFlight === mine) inFlight = null;
  };
  mine.run.then(done, done);
  return mine.run;
}

/** The server's own limits (web `user.schemas.ts`): a stranger entry would make it refuse what is sent later. */
function readEntry(entry: unknown): PrefEntry | null {
  const { v, t } = (entry ?? {}) as { v?: unknown; t?: unknown };
  if (typeof v !== 'string' || v.length > MAX_VALUE) return null;
  return typeof t === 'number' && Number.isSafeInteger(t) && t >= 0 ? { v, t } : null;
}

async function read(uid: string): Promise<PrefsMap> {
  const res = await api.request<{ prefs?: unknown } | null>('/user/prefs', { asUid: uid });
  const prefs = res?.prefs;
  // No settings in the answer is not the same as nothing chosen: discreet mode counts as on then.
  if (typeof prefs !== 'object' || prefs === null || Array.isArray(prefs)) {
    throw new ApiError({ kind: 'decode' });
  }
  const out: PrefsMap = {};
  for (const [key, raw] of Object.entries(prefs)) {
    const entry = readEntry(raw);
    if (entry) out[key] = entry;
    // She chose something, but it cannot be read: on, and older than any real choice.
    else if (key === PREF_KEYS.discreetMode) out[key] = { v: '1', t: 0 };
  }
  return out;
}
