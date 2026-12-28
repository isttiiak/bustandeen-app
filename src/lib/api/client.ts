import { ApiError, httpError } from './errors';

// The one place that talks to the server (doc 04 section 9). No automatic retry except a single one after
// a 401 with a refreshed token: the server refused that request before doing anything.

export const TIMEOUT_MS = 20_000;

export interface Session {
  uid: string;
  token: string;
}

export interface ApiDeps {
  baseUrl: () => string | null;
  /** The signed-in account and a fresh token, or null for a guest. `force` asks for a new token. */
  session: (force: boolean) => Promise<Session | null>;
  client: () => string;
  fetch: typeof fetch;
  log?: (event: string, fields: Record<string, unknown>) => void;
  timeoutMs?: number;
  /** A signed-in call was refused because the account is closed (403 `account_closed`). */
  onAccountClosed?: () => void;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Never personal data: the query string ends up in server logs. */
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
  /** `required` (default) refuses to call without an account; `none` never sends a token. */
  auth?: 'required' | 'none';
  /** The account a queued write belongs to: the call is refused if another one is signed in. */
  asUid?: string;
  /** Sent as `X-Client-Op-Id`. */
  opId?: string;
}

const OP_ID = /^[A-Za-z0-9-]{8,64}$/;

function queryString(query: RequestOptions['query']): string {
  const parts = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
  return parts.length ? `?${parts.join('&')}` : '';
}

export function createApiClient(deps: ApiDeps) {
  async function send(
    base: string,
    path: string,
    opts: RequestOptions,
    token: string | null
  ): Promise<{ res: Response; text: string }> {
    const controller = new AbortController();
    let timedOut = false;
    // Covers the body as well: a server that stalls halfway must not hang the caller.
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, deps.timeoutMs ?? TIMEOUT_MS);
    const started = Date.now();
    const method = opts.method ?? 'GET';
    try {
      const res = await deps.fetch(`${base}${path}${queryString(opts.query)}`, {
        method,
        headers: {
          Accept: 'application/json',
          'X-Client': deps.client(),
          // Reads always go to the server. The phone's HTTP cache measures age with the phone's clock: set back after
          // an earlier read, it repeats the old answer and a change just saved looks undone. It would also keep
          // answers unencrypted on disk; the app has its own cache (`lib/query`). A header, not `cache: 'no-store'`:
          // Expo's fetch ignores that option and React Native's adds a query parameter.
          ...(method === 'GET' ? { 'Cache-Control': 'no-store' } : {}),
          ...(opts.body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(opts.opId ? { 'X-Client-Op-Id': opts.opId } : {}),
        },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: controller.signal,
      });
      const text = await res.text();
      deps.log?.('api', { method, path, status: res.status, ms: Date.now() - started });
      return { res, text };
    } catch {
      const kind = timedOut ? 'timeout' : 'network';
      deps.log?.('api', { method, path, failed: kind, ms: Date.now() - started });
      throw new ApiError({ kind });
    } finally {
      clearTimeout(timer);
    }
  }

  async function tokenFor(opts: RequestOptions, force: boolean): Promise<string | null> {
    if (opts.auth === 'none') return null;
    let session: Session | null;
    try {
      session = await deps.session(force);
    } catch {
      // Refreshing a token needs the network; failing to is not the same as being signed out.
      throw new ApiError({ kind: 'network' });
    }
    if (!session) throw new ApiError({ kind: 'signed_out' });
    if (opts.asUid !== undefined && session.uid !== opts.asUid) {
      throw new ApiError({ kind: 'owner' });
    }
    return session.token;
  }

  async function call<T>(path: string, opts: RequestOptions = {}): Promise<T> {
    const base = deps.baseUrl();
    if (!base) throw new ApiError({ kind: 'config' });
    if (opts.opId !== undefined && !OP_ID.test(opts.opId)) {
      throw new TypeError('Invalid op id');
    }
    const token = await tokenFor(opts, false);
    let { res, text } = await send(base, path, opts, token);
    if (res.status === 401 && token) {
      const fresh = await tokenFor(opts, true);
      ({ res, text } = await send(base, path, opts, fresh));
    }
    let body: unknown;
    let isJson = true;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      isJson = false;
    }
    if (!res.ok) throw httpError(res.status, body, res.headers.get('Retry-After'));
    // For example a login page from a proxy, answered with 200.
    if (!isJson) throw new ApiError({ kind: 'decode', status: res.status });
    return body as T;
  }

  /** Signed-in calls on their way, and whether new ones are refused (`alone`). */
  const underway = new Set<Promise<unknown>>();
  let held = false;

  return {
    /**
     * Runs `work` with the signed-in calls to itself: those on their way finish first, new ones are refused as
     * signed out (the outbox keeps its writes). For deleting the account: its token still works for a while, so a
     * late write or sign-in check would create the account's data again.
     */
    async alone<T>(work: (request: typeof call) => Promise<T>): Promise<T> {
      if (held) throw new ApiError({ kind: 'signed_out' });
      held = true;
      try {
        await Promise.allSettled([...underway]);
        return await work(call);
      } finally {
        held = false;
      }
    },

    /** `path` starts after `/api`, e.g. `/zikr/summary`. The answer is not validated here. */
    async request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
      if (opts.auth === 'none') return call<T>(path, opts);
      if (held) throw new ApiError({ kind: 'signed_out' });
      const sent = call<T>(path, opts);
      underway.add(sent);
      try {
        return await sent;
      } catch (e) {
        if (e instanceof ApiError && e.serverError === 'account_closed') deps.onAccountClosed?.();
        throw e;
      } finally {
        underway.delete(sent);
      }
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
