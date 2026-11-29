import { log, redact, redactText } from '@/lib/logger';

describe('log redaction', () => {
  it('removes tokens, emails, coordinates, queries and cycle paths from text', () => {
    const out = redactText(
      'Bearer abc.def eyJhbGciOiJIUzI1NiJ9.eyJ1.sig for ayesha@example.com at 23.8103,90.4125 ' +
        '/cycle/history/2026-11-01 /zikr/day?date=2026-11-01'
    );
    expect(out).not.toMatch(/abc\.def|eyJ|ayesha|8103|4125|history|date=/);
  });

  it('hides private fields by name, at any depth', () => {
    expect(
      redact({ status: 200, body: { x: 1 }, a: { email: 'x', latitude: 23.8, cycleDay: 3 } })
    ).toEqual({
      status: 200,
      body: '<private>',
      a: { email: '<private>', latitude: '<private>', cycleDay: '<private>' },
    });
    expect(redact(['Bearer zzz', new Error('for a@b.com')])).toEqual([
      'Bearer <token>',
      'Error: for <email>',
    ]);
  });

  it('logs redacted text only', () => {
    const spy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    log('api', { path: '/x', token: 'secret' });
    expect(spy.mock.calls.join(' ')).not.toContain('secret');
    spy.mockRestore();
  });
});
