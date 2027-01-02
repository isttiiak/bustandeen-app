import type { TFunction } from 'i18next';

import { isOwnRecord, type OpenDate } from '@/features/hijri/logic/answers';
import { countryNameIn, eitherDay, openNumbers } from '@/features/hijri/logic/format';
import type { Lang } from '@/features/settings/langStore';
import { addDays, noonOf } from '@/lib/days';
import { digits } from '@/lib/format';

import {
  BENGALI_MONTHS,
  HIJRI_ERA,
  HIJRI_MONTHS,
  SPECIAL_DAY_NAMES,
  type SpecialDayName,
} from '../content/data';
import type { CalendarKind } from './calendarPrefs';
import { eventKind, type DayEvent, type EventDay, type GridKind, type Ymd } from '../data/source';

// Words of the Today's tab. Dates come from the source; this only writes them out.

export type { CalendarKind } from './calendarPrefs';

const localeOf = (lang: Lang) => (lang === 'bn' ? 'bn-BD' : 'en-GB');

/** A civil date in the app language. Noon on the phone's clock, so no time zone can move the day. */
export function civil(ymd: string, lang: Lang, options: Intl.DateTimeFormatOptions): string {
  return noonOf(ymd).toLocaleDateString(localeOf(lang), options);
}
// A Sunday, so weekday w is this plus w days.
const SUNDAY = '2026-11-29';
/** 0 = Sunday ... 6 = Saturday */
export const weekdayName = (w: number, lang: Lang, style: 'short' | 'long') =>
  civil(addDays(SUNDAY, w), lang, { weekday: style });
export const civilLong = (ymd: string, lang: Lang) =>
  civil(ymd, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const civilShort = (ymd: string, lang: Lang) =>
  civil(ymd, lang, { day: 'numeric', month: 'short' });

export const hijriMonth = (month: number, lang: Lang) => HIJRI_MONTHS[month - 1]?.[lang] ?? '';
export const hijriMonthYear = (h: Ymd, lang: Lang) =>
  `${hijriMonth(h.month, lang)} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;
export const hijriDay = (h: Ymd, lang: Lang, open: OpenDate | null = null) =>
  open ? eitherDay(open, lang) : `${digits(h.day, lang)} ${hijriMonth(h.month, lang)}`;
/** When a day's Hijri date begins, or began. `islamicToday` moves on at Maghrib, as the Hijri date does. */
export const maghribNoteKey = (ymd: string, islamicToday: string) =>
  ymd > islamicToday ? 'calendar.maghribNoteNext' : 'calendar.maghribNote';
/** "1 Shawwāl 1448 AH", or both names of a day the moon has not settled. */
export const hijriFull = (h: Ymd, lang: Lang, open: OpenDate | null = null) =>
  `${hijriDay(h, lang, open)} ${digits(h.year, lang)} ${HIJRI_ERA[lang]}`;

/** Whether the country announced this very month; a later month only follows its last announcement. */
const isAnnounced = ({ record, hijri }: EventDay): boolean =>
  record?.hijriYear === hijri.year && record.hijriMonth === hijri.month;

/** Where today's Hijri date comes from, in short (web calendar hero). */
export function sourceShort(d: EventDay, country: string | null, t: TFunction, lang: Lang): string {
  if (d.hijriSource === 'manual') return t('calendar.heroManual');
  if (d.hijriSource === 'none' || !country) return t('calendar.heroUq');
  if (isOwnRecord(d.record)) return t('calendar.heroOwn');
  return t(d.certain && isAnnounced(d) ? 'calendar.heroAnnounced' : 'calendar.heroExpected', {
    country: countryNameIn(country, lang),
  });
}

/** The sentence under a day: announced for its month (its 30th only once the next month is announced too), expected
 *  from an earlier announcement, the person's own adjustment, or Umm al-Qura alone (web `DayDetails`). */
export function sourceLong(d: EventDay, t: TFunction, lang: Lang): string {
  if (d.hijriSource === 'manual') return t('calendar.srcManual');
  const r = d.record;
  if (d.hijriSource === 'none' || !r) return t('calendar.srcNone');
  const month = `${hijriMonth(d.hijri.month, lang)} ${digits(d.hijri.year, lang)}`;
  if (isOwnRecord(r)) {
    if (!isAnnounced(d)) return t('calendar.srcOwnForecast', { month });
    return d.certain
      ? t('calendar.srcOwn', { month, date: civilShort(r.startDate, lang) })
      : t('calendar.srcThirtieth', { month });
  }
  const country = countryNameIn(r.country, lang);
  if (!isAnnounced(d)) return t('calendar.srcForecast', { month, country });
  return d.certain
    ? t('calendar.srcRecord', { month, date: civilShort(r.startDate, lang), country })
    : t('calendar.srcThirtieth', { month });
}

/** Always in Bangla, as on the website, so it never reads like the other two dates. */
export const bengaliMonthYear = (b: Ymd) =>
  `${BENGALI_MONTHS[b.month - 1] ?? ''} ${digits(b.year, 'bn')} বঙ্গাব্দ`;
export const bengaliDate = (b: Ymd) => `${digits(b.day, 'bn')} ${bengaliMonthYear(b)}`;

const special = (id: keyof typeof SPECIAL_DAY_NAMES): SpecialDayName => SPECIAL_DAY_NAMES[id];

export function eventName(e: DayEvent, lang: Lang): string {
  if (e.type === 'islamic') return special(e.id).name[lang];
  return (e.type === 'holiday' ? e.holiday : e.day)[lang];
}

/** The name, with "expected" on an Eid al-Fiṭr that is not announced yet (`expected`: hijri `useMoonOpen`). */
export function eventTitle(
  e: DayEvent,
  ymd: string,
  expected: (ymd: string) => boolean,
  t: TFunction,
  lang: Lang
): string {
  const name = eventName(e, lang);
  return e.type === 'islamic' && e.id === 'eid_fitr' && expected(ymd)
    ? t('calendar.expectedName', { name })
    : name;
}

/** The name where no line under it says the kind: an optional holiday says so itself. */
export function eventTitleWithKind(
  e: DayEvent,
  ymd: string,
  expected: (ymd: string) => boolean,
  t: TFunction,
  lang: Lang
): string {
  const title = eventTitle(e, ymd, expected, t, lang);
  return eventKind(e) === 'optional' ? `${title} (${t('calendar.holidayKind.optional')})` : title;
}

/** The line under a name: what kind of day it is. */
export function eventDetail(e: DayEvent, t: TFunction, lang: Lang): string {
  if (e.type === 'islamic') return special(e.id).badge[lang];
  if (e.type === 'national') return t('calendar.kind.national');
  const kind = eventKind(e);
  return [
    t(`calendar.kind.${kind}`),
    ...(kind === 'holiday' ? [t(`calendar.holidayKind.${e.holiday.kind}`)] : []),
    ...(e.holiday.moon ? [t('calendar.moonDependent')] : []),
  ].join(' · ');
}

export function inDays(n: number, t: TFunction, lang: Lang): string {
  return n === 1 ? t('calendar.tomorrow') : t('calendar.inDays', { n: digits(n, lang) });
}

/** "June 2026" or "Muharram 1448 AH". */
export const monthTitle = (d: EventDay, kind: GridKind, lang: Lang) =>
  kind === 'greg'
    ? civil(d.ymd, lang, { month: 'long', year: 'numeric' })
    : hijriMonthYear(d.hijri, lang);

/** The months of another calendar that a run of days spans, as the website writes them. */
export function monthSpan(days: readonly EventDay[], kind: CalendarKind, lang: Lang): string {
  const a = days[0];
  const z = days.at(-1);
  if (!a || !z) return '';
  const part = (d: EventDay) =>
    kind === 'greg'
      ? { name: civil(d.ymd, lang, { month: 'long' }), year: digits(d.ymd.slice(0, 4), lang) }
      : kind === 'hijri'
        ? { name: hijriMonth(d.hijri.month, lang), year: digits(d.hijri.year, lang) }
        : { name: BENGALI_MONTHS[d.bengali.month - 1] ?? '', year: digits(d.bengali.year, 'bn') };
  const suffix = kind === 'hijri' ? ` ${HIJRI_ERA[lang]}` : kind === 'bn' ? ' বঙ্গাব্দ' : '';
  const [from, to] = [part(a), part(z)];
  if (from.name === to.name && from.year === to.year) return `${to.name} ${to.year}${suffix}`;
  const fromYear = from.year !== to.year ? ` ${from.year}` : '';
  return `${from.name}${fromYear} - ${to.name} ${to.year}${suffix}`;
}

/** A day's number in a calendar. */
export function dayNumber(
  d: EventDay,
  kind: CalendarKind,
  lang: Lang,
  open: OpenDate | null = null
): string {
  if (kind === 'hijri' && open) return openNumbers(open, lang).replaceAll(' ', '');
  if (kind === 'greg') return digits(Number(d.ymd.slice(8)), lang);
  return kind === 'hijri' ? digits(d.hijri.day, lang) : digits(d.bengali.day, 'bn');
}

export function isMonthStart(d: EventDay, kind: CalendarKind): boolean {
  if (kind === 'greg') return d.ymd.endsWith('-01');
  return (kind === 'hijri' ? d.hijri.day : d.bengali.day) === 1;
}

/** "15 Feb", and in Bangla the whole month's name, as in the approved pictures. */
export const dayText = (ymd: string, lang: Lang, year = false): string =>
  civil(ymd, lang, {
    day: 'numeric',
    month: lang === 'bn' ? 'long' : 'short',
    ...(year ? { year: 'numeric' } : {}),
  });
