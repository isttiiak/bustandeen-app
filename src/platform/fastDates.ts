// Hermes on Android builds a new formatter in every `toLocaleTimeString` and `toLocaleDateString`: about 10 ms each on an
// emulator, against 0.03 ms with one that is kept, and a page can show twenty times. Core (read-only here) formats this way
// too, so the two methods themselves keep their formatters. What cannot be answered surely the same goes to the engine's own
// method.

const TIME_FIELDS = ['hour', 'minute', 'second', 'dayPeriod', 'fractionalSecondDigits'] as const;
const DATE_FIELDS = ['weekday', 'year', 'month', 'day'] as const;

// The phone still writes the old spelling; Bangla Academy's, and the website's, ends in a short i.
const BN_MONTHS: readonly (readonly [string, string])[] = [
  ['জানুয়ারী', 'জানুয়ারি'],
  ['ফেব্রুয়ারী', 'ফেব্রুয়ারি'],
];

/** The month names of a Bangla date as they are written today. The phone may write য় as one character or as two. */
export function bnMonths(text: string): string {
  const nfc = text.normalize('NFC');
  const out = BN_MONTHS.reduce(
    (s, [old, now]) => s.replaceAll(old.normalize('NFC'), now.normalize('NFC')),
    nfc
  );
  return out === nfc ? text : out;
}

type Method = 'toLocaleTimeString' | 'toLocaleDateString';
type Args = [locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions];

/** The method with kept formatters; `original` answers the rest. Exported for its test. */
export function keepFormatters(
  original: (this: Date, ...args: Args) => string,
  fields: readonly (keyof Intl.DateTimeFormatOptions)[]
): (this: Date, ...args: Args) => string {
  const kept = new Map<string, Intl.DateTimeFormat>();
  const format = function (this: Date, ...[locales, options]: Args): string {
    const ms = this.getTime();
    if (
      typeof locales !== 'string' ||
      !options ||
      Number.isNaN(ms) ||
      // Without one of its fields the method adds its own.
      !fields.some((f) => options[f] !== undefined) ||
      options.timeZoneName !== undefined
    )
      return original.call(this, locales, options);
    const key = `${locales}|${JSON.stringify(options)}`;
    let f = kept.get(key);
    if (!f) {
      f = new Intl.DateTimeFormat(locales, { ...options, timeZone: options.timeZone ?? 'UTC' });
      kept.set(key, f);
    }
    // With no zone asked for, the phone's own clock is written as if it were UTC's: a formatter kept for the phone's zone
    // would go on in the old one after a journey.
    return f.format(options.timeZone ? ms : ms - this.getTimezoneOffset() * 60_000);
  };
  return function (this: Date, locales, options) {
    const text = format.call(this, locales, options);
    return typeof locales === 'string' && locales.startsWith('bn') ? bnMonths(text) : text;
  };
}

let done = false;
export function installDateFormatters(): void {
  if (done) return;
  done = true;
  const patch = (name: Method, fields: Parameters<typeof keepFormatters>[1]) => {
    // eslint-disable-next-line no-extend-native -- the one place, for the reason at the top
    Date.prototype[name] = keepFormatters(Date.prototype[name], fields) as Date[Method];
  };
  patch('toLocaleTimeString', TIME_FIELDS);
  patch('toLocaleDateString', DATE_FIELDS);
}
