import { bnMonths, keepFormatters } from '@/platform/fastDates';

// The engine's own methods: nothing here binds core, which is what replaces them.
const ownTime = Date.prototype.toLocaleTimeString;
const ownDate = Date.prototype.toLocaleDateString;

describe('kept date formatters', () => {
  const time = keepFormatters(ownTime, ['hour', 'minute', 'second']);
  const date = keepFormatters(ownDate, ['weekday', 'year', 'month', 'day']);
  const TIMES: Intl.DateTimeFormatOptions[] = [
    { hour: '2-digit', minute: '2-digit', hour12: true },
    { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Dhaka' },
    {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'Europe/London',
    },
    { hour: 'numeric', minute: '2-digit', hour12: false },
    { hour: 'numeric', timeZoneName: 'short' },
    {},
  ];
  const DATES: Intl.DateTimeFormatOptions[] = [
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    { month: 'short', day: 'numeric', timeZone: 'America/New_York' },
    { hour: '2-digit' },
    {},
  ];
  // Every 13 hours for a year: both sides of midnight, noon and each clock change.
  const days = Array.from(
    { length: 680 },
    (_, i) => new Date(Date.UTC(2027, 0, 1) + i * 13 * 3.6e6)
  );

  it.each(['en-US', 'bn', 'bn-BD'])('write exactly what the engine writes (%s)', (lang) => {
    for (const d of days) {
      for (const o of TIMES) expect(time.call(d, lang, o)).toBe(ownTime.call(d, lang, o));
      for (const o of DATES)
        expect(date.call(d, lang, o)).toBe(
          lang === 'en-US' ? ownDate.call(d, lang, o) : bnMonths(ownDate.call(d, lang, o))
        );
    }
  });

  it('leave a missing language, missing options and a date that is none to the engine', () => {
    const d = days[3]!;
    expect(time.call(d)).toBe(ownTime.call(d));
    expect(time.call(d, 'en-US')).toBe(ownTime.call(d, 'en-US'));
    expect(time.call(new Date(NaN), 'en-US', TIMES[0])).toBe('Invalid Date');
  });

  it('follow the phone to another zone', () => {
    const d = new Date(Date.UTC(2027, 0, 10, 12, 0));
    const offset = jest.spyOn(d, 'getTimezoneOffset');
    offset.mockReturnValue(-360);
    expect(time.call(d, 'en-US', TIMES[0])).toMatch(/^06:00\sPM$/);
    offset.mockReturnValue(0);
    expect(time.call(d, 'en-US', TIMES[0])).toMatch(/^12:00\sPM$/);
  });

  it('write the Bangla months as they are spelled today, whichever way the phone builds the letters', () => {
    const old = jest.fn(() => '৮ ফেব্রুয়ারী ২০২৭') as unknown as typeof ownDate;
    const write = keepFormatters(old, ['day']);
    expect(write.call(days[0]!, 'bn-BD').normalize('NFC')).toBe('৮ ফেব্রুয়ারি ২০২৭'.normalize('NFC'));
    expect(bnMonths('জানুয়ারী'.normalize('NFD'))).toBe('জানুয়ারি'.normalize('NFC'));
    expect(bnMonths('৮ মার্চ')).toBe('৮ মার্চ');
  });

  it('make a formatter once', () => {
    const spy = jest.spyOn(Intl, 'DateTimeFormat');
    const t = keepFormatters(ownTime, ['hour']);
    for (const d of days.slice(0, 50)) t.call(d, 'en-US', { hour: '2-digit' });
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
});
