import { ApiError } from '@/lib/api/errors';

// What to do with a queued write after an attempt (doc 04 section 5; the web's `utils/outboxRetry.ts`).

const BACKOFF_BASE_MS = 30_000;
/** No connection reached the server, so trying again costs it nothing: 5 s, 10 s, 20 s ... */
const NO_ANSWER_BASE_MS = 5_000;
const BACKOFF_MAX_MS = 15 * 60_000;
/** The web drops a write after 14 days; here it becomes `dead` and stays visible (O19). */
export const MAX_OP_AGE_MS = 14 * 24 * 3_600_000;

/** A refused or too old write is deleted this long after it was given up; the person was told then. */
export const KEEP_REFUSED_MS = 30 * 24 * 3_600_000;

/** For writes from before a closed account came back: nothing could be sent while it was closed, up to 30 days. Not
 *  longer, because the server recognises a repeated op id for 30 days. */
export const MAX_OP_AGE_RETURNED_MS = 28 * 24 * 3_600_000;

export const isTooOld = (createdAt: number, now: number, maxAge = MAX_OP_AGE_MS): boolean =>
  now - createdAt > maxAge;

/** 30 s, 60 s, 2 min ... up to 15 min; a `Retry-After` in seconds counts within the same cap. `noAnswer`: the phone was
 *  offline, and the write should go soon after the connection is back. */
export function backoffMs(attempts: number, retryAfter?: number, noAnswer = false): number {
  const base = noAnswer ? NO_ANSWER_BASE_MS : BACKOFF_BASE_MS;
  const exp = Math.min(BACKOFF_MAX_MS, base * 2 ** Math.max(0, attempts - 1));
  return retryAfter ? Math.min(BACKOFF_MAX_MS, Math.max(exp, retryAfter * 1000)) : exp;
}

export type Outcome =
  /** Try again after a growing delay. */
  | 'retry'
  /** Keep it, stop everything, ask for a sign-in. */
  | 'pause_auth'
  /** Keep it, stop, ask the person to fix the phone's date. No timer. */
  | 'pause_clock'
  /** Keep it and stop: nobody, or somebody else, is signed in, the account is closed, or this build has no server. */
  | 'stop'
  /** The server refused this write for good. */
  | 'failed'
  /** Our own bug: one id used on two routes. */
  | 'dead';

export function outcomeOf(error: unknown): Outcome {
  // Not an answer from the server (a bug in our own code): never throw the write away for it.
  if (!(error instanceof ApiError)) return 'retry';
  switch (error.kind) {
    case 'config':
    case 'owner':
    case 'signed_out':
      return 'stop';
    case 'network':
    case 'timeout':
    // Not our server's answer (a captive portal, a proxy page): the op id makes sending again safe.
    case 'decode':
      return 'retry';
    case 'http':
      break;
  }
  const status = error.status ?? 0;
  // It waits until the person brings the account back; the auth store hears of it from the API client.
  if (status === 403 && error.serverError === 'account_closed') return 'stop';
  if (status === 401) return 'pause_auth';
  if (status === 400 && error.code === 'client_day_mismatch') return 'pause_clock';
  if (status === 422 && error.serverError === 'op_id_reused') return 'dead';
  if ([403, 408, 409, 425, 429].includes(status) || status >= 500) return 'retry';
  // 1xx-3xx never reach here as success; only a real 4xx is a refusal.
  return status >= 400 ? 'failed' : 'retry';
}
