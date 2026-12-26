import { daysBetween, resolveHijriDay, type HijriInputs, type HijriYmd } from '@bustandeen/core';

import { openDay, type OpenDay } from './openDay';

// A person's own Hijri setting is a fixed number of days: it does not move when their country announces a month. Where
// that country's announcements are entered, the app offers Automatic again. It only offers: the choice stays theirs,
// as some people follow another announcement on purpose.

/** A country counts as followed while its latest announcement is no older than this. */
export const FOLLOWED_DAYS = 90;

export interface DateShown {
  hijri: HijriYmd;
  open: OpenDay | null;
}

export interface AutoOffer {
  country: string;
  /** The day's date by the country's announcements, and by the person's own setting. */
  auto: DateShown;
  own: DateShown;
  /** The month Home offers it for ("1448-10"), when that month matters, the two dates differ and the country's is
   *  announced, or is shown as open; else null. A forecast is never shown as the country's date. */
  homeMonth: string | null;
}

/** The month that is starting, from the evening of the 29th: Ramaḍān and Shawwāl to their 3rd, Dhul Ḥijjah to its 8th
 *  (ʿArafah is the 9th). Null at any other time. */
function startingMonth({ year, month, day }: HijriYmd): { year: number; month: number } | null {
  // The 30th is what the evening of the 29th shows, or a real 30th.
  if (day >= 30 && (month === 8 || month === 9 || month === 11)) return { year, month: month + 1 };
  const last = month === 9 || month === 10 ? 3 : month === 12 ? 8 : 0;
  return day <= last ? { year, month } : null;
}

/** What to offer on an Islamic day; null on Automatic, and where the country has no recent announcement. */
export function autoOffer(inputs: HijriInputs, day: string): AutoOffer | null {
  if (!inputs.manual || !inputs.country) return null;
  const country = { ...inputs, manual: false, userOffset: 0 };
  const { hijri, record } = resolveHijriDay({ ...country, day });
  if (!record || daysBetween(record.startDate, day) > FOLLOWED_DAYS) return null;
  const auto = { hijri, open: openDay(country, day) };
  const own = { hijri: resolveHijriDay({ ...inputs, day }).hijri, open: openDay(inputs, day) };
  const same =
    auto.open === own.open && hijri.month === own.hijri.month && hijri.day === own.hijri.day;
  const month = same ? null : startingMonth(hijri);
  const known =
    auto.open !== null ||
    inputs.records.some(
      (r) =>
        r.country === inputs.country && r.hijriYear === month?.year && r.hijriMonth === month.month
    );
  return {
    country: inputs.country,
    auto,
    own,
    homeMonth: month && known ? `${month.year}-${month.month}` : null,
  };
}
