import { createApiClient, type ApiDeps } from '@/lib/api/client';
import { resolveBaseUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/errors';

type Init = { method: string; headers: Record<string, string>; body?: string; signal: AbortSignal };

function answer(status: number, body: string, headers: Record<string, string> = {}): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k: string) => headers[k] ?? null },
    text: () => Promise.resolve(body),
  } as unknown as Response;
}

function setup(answers: Response[], over: Partial<ApiDeps> = {}) {
  const calls: { url: string; init: Init }[] = [];
  const session = jest.fn((force: boolean) =>
    Promise.resolve({ uid: 'u1', token: force ? 'fresh' : 'old' })
  );
  const logs: unknown[] = [];
  const client = createApiClient({
    baseUrl: () => 'https://api.test/api',
    session,
    client: () => 'bustandeen-android/1.0.0 (7)',
    fetch: ((url: string, init: Init) => {
      calls.push({ url, init });
      return Promise.resolve(answers.shift()!);
    }) as unknown as typeof fetch,
    log: (event, fields) => logs.push({ event, ...fields }),
    ...over,
  });
  return { client, calls, session, logs };
}

const failure = async (p: Promise<unknown>): Promise<ApiError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return e as ApiError;
  }
  throw new Error('expected a failure');
};

describe('base URL', () => {
  it('has no default and refuses production in development', () => {
    expect(resolveBaseUrl(undefined, true)).toBeNull();
    expect(resolveBaseUrl('  ', false)).toBeNull();
    expect(resolveBaseUrl('https://bustandeen.com/api', true)).toBeNull();
    expect(resolveBaseUrl('https://WWW.bustandeen.com/api', true)).toBeNull();
    expect(resolveBaseUrl('https://user@bustandeen.com/api', true)).toBeNull();
    expect(resolveBaseUrl('https://bustandeen.com/api/', false)).toBe('https://bustandeen.com/api');
  });

  it('allows plain HTTP in development only', () => {
    expect(resolveBaseUrl('http://10.0.2.2:5001/api', true)).toBe('http://10.0.2.2:5001/api');
    expect(resolveBaseUrl('http://10.0.2.2:5001/api', false)).toBeNull();
    expect(resolveBaseUrl('javascript:alert(1)', true)).toBeNull();
  });
});

describe('API client', () => {
  it('sends the token, client name, op id and body', async () => {
    const { client, calls } = setup([answer(200, '{"ok":true,"later":1}')]);
    const res = await client.request('/zikr/increment/batch', {
      method: 'POST',
      body: { a: 1 },
      opId: 'op-12345678',
      query: { today: '2026-11-29', none: undefined },
    });
    expect(res).toEqual({ ok: true, later: 1 });
    expect(calls[0]!.url).toBe('https://api.test/api/zikr/increment/batch?today=2026-11-29');
    expect(calls[0]!.init).toMatchObject({
      method: 'POST',
      body: '{"a":1}',
      headers: {
        Authorization: 'Bearer old',
        'X-Client': 'bustandeen-android/1.0.0 (7)',
        'X-Client-Op-Id': 'op-12345678',
        'Content-Type': 'application/json',
      },
    });
  });

  it('keeps every read out of the HTTP cache of the phone, with the address unchanged', async () => {
    const read = setup([answer(401, '{}'), answer(200, '{}')]);
    await read.client.request('/fasting', { query: { date: '2026-12-23' } });
    // The second one is the retry with a fresh token.
    expect(read.calls.map((c) => c.init.headers['Cache-Control'])).toEqual([
      'no-store',
      'no-store',
    ]);
    expect(read.calls[1]!.url).toBe('https://api.test/api/fasting?date=2026-12-23');

    const pub = setup([answer(200, '{}')]);
    await pub.client.request('/calendar/moon-sighting', { auth: 'none' });
    expect(pub.calls[0]!.init.headers['Cache-Control']).toBe('no-store');

    const write = setup([answer(200, '{}')]);
    await write.client.request('/fasting/log', { method: 'PUT', body: {} });
    expect(write.calls[0]!.init.headers).not.toHaveProperty('Cache-Control');
  });

  it('never sends a token on a public call, nor calls without an account', async () => {
    const pub = setup([answer(200, '{}')]);
    await pub.client.request('/health', { auth: 'none' });
    expect(pub.session).not.toHaveBeenCalled();
    expect(pub.calls[0]!.init.headers.Authorization).toBeUndefined();

    const guest = setup([], { session: () => Promise.resolve(null) });
    expect((await failure(guest.client.request('/zikr/summary'))).kind).toBe('signed_out');
    expect(guest.calls).toHaveLength(0);
  });

  it('refuses a call made for another account', async () => {
    const { client, calls } = setup([]);
    expect((await failure(client.request('/x', { asUid: 'u2' }))).kind).toBe('owner');
    expect(calls).toHaveLength(0);
  });

  it('refreshes the token once after a 401, then gives up', async () => {
    const ok = setup([answer(401, '{"ok":false}'), answer(200, '{"ok":true}')]);
    await ok.client.request('/x', { opId: 'op-12345678', method: 'POST', body: {} });
    expect(ok.calls.map((c) => c.init.headers.Authorization)).toEqual([
      'Bearer old',
      'Bearer fresh',
    ]);
    expect(ok.calls[1]!.init.headers['X-Client-Op-Id']).toBe('op-12345678');

    const bad = setup([answer(401, '{}'), answer(401, '{}')]);
    expect(await failure(bad.client.request('/x'))).toMatchObject({ kind: 'http', status: 401 });
    expect(bad.calls).toHaveLength(2);
  });

  it('maps server errors without putting their text in the message', async () => {
    const { client } = setup([
      answer(
        400,
        '{"ok":false,"error":"Validation failed a@b.co","code":"client_day_mismatch","details":[1]}',
        { 'Retry-After': '40' }
      ),
    ]);
    const e = await failure(client.request('/x'));
    expect(e).toMatchObject({ status: 400, code: 'client_day_mismatch', retryAfter: 40 });
    expect(e.details).toEqual([1]);
    expect(e.message).toBe('API http 400');
  });

  it('survives odd error bodies, and a page that is not JSON', async () => {
    for (const body of ['<html>', '', 'null', '[]', '"x"']) {
      const { client } = setup([answer(502, body)]);
      expect(await failure(client.request('/x'))).toMatchObject({ kind: 'http', status: 502 });
    }
    const page = setup([answer(200, '<html>login</html>')]);
    expect((await failure(page.client.request('/x'))).kind).toBe('decode');
  });

  it('tells a timeout from no network, and a failed token refresh from being signed out', async () => {
    const hang = setup([], {
      timeoutMs: 5,
      fetch: ((_u: string, init: Init) =>
        new Promise((_r, reject) =>
          init.signal.addEventListener('abort', () => reject(new Error('aborted')))
        )) as unknown as typeof fetch,
    });
    expect((await failure(hang.client.request('/x'))).kind).toBe('timeout');

    const off = setup([], { fetch: () => Promise.reject(new TypeError('Network request failed')) });
    expect((await failure(off.client.request('/x'))).kind).toBe('network');

    const token = setup([], { session: () => Promise.reject(new Error('offline')) });
    expect((await failure(token.client.request('/x'))).kind).toBe('network');
  });

  it('makes no call without a base URL, or with a bad op id', async () => {
    const none = setup([], { baseUrl: () => null });
    expect((await failure(none.client.request('/x'))).kind).toBe('config');
    const bad = setup([]);
    await expect(bad.client.request('/x', { opId: 'no' })).rejects.toThrow('Invalid op id');
    expect(bad.calls).toHaveLength(0);
  });

  it('logs no body, token or query', async () => {
    const { client, logs } = setup([answer(200, '{"secret":"s"}')]);
    await client.request('/x', { method: 'POST', body: { note: 'private' }, query: { q: 'mine' } });
    expect(JSON.stringify(logs)).not.toMatch(/private|old|mine|secret/);
  });
});
