import {
  daysBetween,
  recordShift,
  resolveHijriDay,
  ummAlQura,
  type HijriInputs,
  type HijriYmd,
  type MoonSightingRecord,
} from '@bustandeen/core';

import { addDays } from '@/lib/days';

import type { OpenDay } from './openDay';

// Where no admin enters a country's announcements, the person tells the app what was announced where they are: the first
// fast, Eid al-Fiṭr, Eid al-Aḍḥā. An answer is kept as the person's own moon record, in the shape of an admin's, so core
// turns it into dates as it does those. The app offers only possible dates (a month has 29 or 30 days) and never says
// which one is right. Pure: nothing here reads the phone, and an answer never leaves it.

/** Countries whose announcements our admins enter: never asked, even while a record is late. */
const COVERED: readonly string[] = ['BD'];
/** Any other country counts as covered while its latest entered announcement is no older than this. */
export const FOLLOWED_DAYS = 90;

/** The months asked about: Ramaḍān, Shawwāl (Eid al-Fiṭr) and Dhul Ḥijjah (Eid al-Aḍḥā). */
export type AskedMonth = 9 | 10 | 12;
const ASKED: readonly number[] = [9, 10, 12] satisfies AskedMonth[];

export interface MonthRef {
  year: number;
  month: AskedMonth;
}
export const monthKey = ({ year, month }: MonthRef): string => `${year}-${month}`;

export interface Answer extends MonthRef {
  country: string;
  /** The 1st of the month. */
  start: string;
  /** Entered announcements that cannot be true beside it, which the person has seen and not followed (`seenAs`). */
  kept?: string[];
}

/** The day a question names: the 1st, but the 10th of Dhul Ḥijjah. */
export const namedDay = (month: AskedMonth, start: string): string =>
  month === 12 ? addDays(start, 9) : start;

const OWN_ID = 'own';
/** Whether a record is the person's answer, not an announcement an admin entered. */
export const isOwnRecord = (r: Pick<MoonSightingRecord, 'id'> | undefined): boolean =>
  r?.id === OWN_ID;

const asRecord = (a: Answer): MoonSightingRecord => ({
  id: OWN_ID,
  country: a.country,
  hijriYear: a.year,
  hijriMonth: a.month,
  startDate: a.start,
  effectiveFrom: a.start,
  offset: 0,
  note: '',
});

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The saved answers, keeping only well-formed ones that core can use. */
export function parseAnswers(raw: string | undefined): Answer[] {
  try {
    const parsed: unknown = JSON.parse(raw ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return (parsed as (Partial<Answer> | null)[]).filter(
      (a): a is Answer =>
        !!a &&
        typeof a === 'object' &&
        typeof a.country === 'string' &&
        typeof a.year === 'number' &&
        ASKED.includes(a.month as number) &&
        typeof a.start === 'string' &&
        DATE.test(a.start) &&
        recordShift(asRecord(a as Answer)) !== null &&
        (a.kept === undefined || Array.isArray(a.kept))
    );
  } catch {
    return [];
  }
}

const isCoveredCountry = (country: string) => COVERED.includes(country);

/** The answers that count now: those for the person's country, where our admins do not cover it. */
export const answersFor = (country: string | null, answers: readonly Answer[]): Answer[] =>
  !country || isCoveredCountry(country) ? [] : answers.filter((a) => a.country === country);

interface Start {
  index: number;
  start: string;
}
const startOf = (a: MonthRef, start: string): Start => ({ index: a.year * 12 + a.month, start });
const recordStart = (r: MoonSightingRecord): Start => ({
  index: r.hijriYear * 12 + r.hijriMonth,
  start: r.startDate,
});
/** Whether two month starts can both be true: every month between them has 29 or 30 days. */
function fits(a: Start, b: Start): boolean {
  const [from, to] = a.index <= b.index ? [a, b] : [b, a];
  const months = to.index - from.index;
  const days = daysBetween(from.start, to.start);
  return days >= 29 * months && days <= 30 * months;
}

const announcedStart = (stored: HijriInputs, m: MonthRef): string | undefined =>
  stored.records.find(
    (r) => r.country === stored.country && r.hijriYear === m.year && r.hijriMonth === m.month
  )?.startDate;

/** The inputs once the person has answered. */
export interface PersonInputs extends HijriInputs {
  /** The announcements as entered, also those left out of `records` because the answers say otherwise. */
  announced?: readonly MoonSightingRecord[];
}

/**
 * The inputs with the person's answers in them: an answer stands before their own -2 to +2 and before an entered
 * announcement that says otherwise, until they choose that one (`differenceOn`). One that agrees is the announcement.
 */
export function withAnswers(stored: HijriInputs, answers: readonly Answer[]): PersonInputs {
  const mine = answersFor(stored.country, answers);
  if (!mine.length) return stored;
  const own = mine.filter((a) => announcedStart(stored, a) !== a.start);
  return {
    ...stored,
    manual: false,
    userOffset: 0,
    announced: stored.records,
    records: [
      ...stored.records.filter(
        (r) =>
          r.country !== stored.country ||
          own.every((a) => fits(startOf(a, a.start), recordStart(r)))
      ),
      ...own.map(asRecord),
    ],
  };
}

/** Whether the app asks this person: nobody enters their country's announcements, or they follow other ones. */
export function isAsked(stored: HijriInputs, answers: readonly Answer[], day: string): boolean {
  const { country } = stored;
  if (!country || isCoveredCountry(country)) return false;
  const recent = (start: string) => daysBetween(start, day) <= FOLLOWED_DAYS;
  const entered = stored.records.some(
    (r) => r.country === country && recordShift(r) !== null && recent(r.startDate)
  );
  return (
    !entered ||
    answersFor(country, answers).some(
      (a) => recent(a.start) && announcedStart(stored, a) !== a.start
    )
  );
}

/** The month that is starting, from the evening of the 29th: Ramaḍān and Shawwāl to their 3rd, Dhul Ḥijjah to its 8th
 *  (ʿArafah is the 9th). Null at any other time. */
export function startingMonth({ year, month, day }: HijriYmd): MonthRef | null {
  // The 30th is what the evening of the 29th shows, or a real 30th.
  if (day >= 30 && (month === 8 || month === 9 || month === 11))
    return { year, month: (month + 1) as AskedMonth };
  const last = month === 9 || month === 10 ? 3 : month === 12 ? 8 : 0;
  return day <= last ? { year, month: month as AskedMonth } : null;
}

/** Umm al-Qura's 1st of a month that begins within `reach` days of `day`. */
function ummAlQuraStart({ year, month }: MonthRef, day: string, reach = 12): string | null {
  for (let i = -reach; i <= reach; i += 1) {
    const d = addDays(day, i);
    const h = ummAlQura(d);
    if (h.day === 1 && h.month === month && h.year === year) return d;
  }
  return null;
}

/** The dates a month can begin on, by its 1st: a day before Umm al-Qura to two after, as far as the person's other
 *  answers allow. `likely`: Umm al-Qura's date and the day after; after a known first fast, both dates of Eid. */
function startsOf(
  m: MonthRef,
  first: string,
  mine: readonly Answer[]
): { likely: string[]; others: string[]; afterFirstFast: boolean } {
  const rest = mine.filter((a) => monthKey(a) !== monthKey(m));
  const all = [-1, 0, 1, 2]
    .map((n) => addDays(first, n))
    .filter((s) => rest.every((a) => fits(startOf(a, a.start), startOf(m, s))));
  const afterFirstFast = m.month === 10 && rest.some((a) => a.year === m.year && a.month === 9);
  const usual = [first, addDays(first, 1)];
  const near = afterFirstFast ? all : all.filter((s) => usual.includes(s));
  const likely = near.length ? near : all;
  return { likely, others: all.filter((s) => !likely.includes(s)), afterFirstFast };
}

export interface Question {
  month: MonthRef;
  /** `tomorrow` and `today`: is it Eid, or the 30th fast. `dates`: which date it is, or (`past`) was. */
  kind: 'tomorrow' | 'today' | 'dates';
  past: boolean;
  /** Possible 1sts of the month, soonest first. */
  likely: string[];
  others: string[];
}

/** What to ask on an Islamic day (`day`; `today`: the civil date), or null. */
export function questionOn(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string,
  today: string
): Question | null {
  if (!isAsked(stored, answers, day)) return null;
  const inputs = withAnswers(stored, answers);
  // A date that runs behind Umm al-Qura's would ask only after a possible first day, so its 1st asks too.
  const uq = ummAlQura(day);
  const month =
    startingMonth(resolveHijriDay({ ...inputs, day }).hijri) ??
    (uq.day < 30 ? startingMonth(uq) : null);
  if (!month || announcedStart(inputs, month)) return null;
  const first = ummAlQuraStart(month, day);
  if (!first) return null;
  const { likely, others, afterFirstFast } = startsOf(
    month,
    first,
    answersFor(stored.country, answers)
  );
  const all = [...likely, ...others].sort();
  const [soonest] = all;
  const last = all.at(-1);
  // Not before the evening of the first day it can be.
  if (!soonest || !last || day < soonest) return null;
  const either = afterFirstFast && likely.length === 2;
  const kind =
    either && today < soonest ? 'tomorrow' : either && today === soonest ? 'today' : 'dates';
  return { month, kind, past: today >= namedDay(month.month, last), likely, others };
}

/** A month the person can answer for in the date setting, with every possible date and their answer. */
export interface Answerable {
  month: MonthRef;
  starts: string[];
  answer: Answer | null;
}

/** The months whose beginning can be known on `day`, and still matters: those of the last 90 days, oldest first. */
export function answerableOn(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string
): Answerable[] {
  const mine = answersFor(stored.country, answers);
  const out: Answerable[] = [];
  for (let i = -FOLLOWED_DAYS; i <= 3; i += 1) {
    const first = addDays(day, i);
    const h = ummAlQura(first);
    if (h.day !== 1 || !ASKED.includes(h.month)) continue;
    const month: MonthRef = { year: h.year, month: h.month as AskedMonth };
    const { likely, others } = startsOf(month, first, mine);
    const starts = [...likely, ...others].sort();
    const answer = mine.find((a) => monthKey(a) === monthKey(month)) ?? null;
    if (answer || (starts[0] && starts[0] <= day)) out.push({ month, starts, answer });
  }
  return out;
}

/** An entered announcement that cannot be true beside the person's answer, not chosen between yet. */
export interface Difference {
  month: MonthRef;
  announced: string;
  /** Their answer for the same month, or for another one that it does not fit. */
  own: { month: MonthRef; start: string };
  /** Other answers that following the announcement would remove as well. */
  others: AskedMonth[];
}

const seenAs = (r: MoonSightingRecord) =>
  `${monthKey({ year: r.hijriYear, month: r.hijriMonth as AskedMonth })}:${r.startDate}`;
const isAskedMonth = (r: MoonSightingRecord) => ASKED.includes(r.hijriMonth);
const against = (r: MoonSightingRecord) => (a: Answer) =>
  !fits(startOf(a, a.start), recordStart(r));

/** The announcements the person has not chosen about, each with the answers it does not fit. */
const undecided = (stored: HijriInputs, answers: readonly Answer[]) =>
  stored.records
    .filter((r) => r.country === stored.country && isAskedMonth(r) && recordShift(r) !== null)
    .map((record) => ({ record, own: answersFor(stored.country, answers).filter(against(record)) }))
    .filter(({ record, own }) => own.some((a) => !a.kept?.includes(seenAs(record))));

export function differenceOn(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string
): Difference | null {
  // Once the month is over, the choice would change nothing they can still do.
  const now = undecided(stored, answers).find(
    ({ record }) => daysBetween(record.startDate, day) < 30
  );
  if (!now) return null;
  const { record } = now;
  const month: MonthRef = { year: record.hijriYear, month: record.hijriMonth as AskedMonth };
  const own = now.own.find((a) => monthKey(a) === monthKey(month)) ?? now.own.at(-1)!;
  return {
    month,
    announced: record.startDate,
    own: { month: { year: own.year, month: own.month }, start: own.start },
    others: now.own.filter((a) => a !== own).map((a) => a.month),
  };
}

/** Whether an announcement calls this day Eid or Tashrīq while the person has not chosen between it and their answer:
 *  nothing reminds them to fast then. */
export function isDisputedEid(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string
): boolean {
  return undecided(stored, answers).some(({ record }) => {
    const n = daysBetween(record.startDate, day);
    return record.hijriMonth === 10 ? n === 0 : record.hijriMonth === 12 && n >= 9 && n <= 12;
  });
}

/** The answers with a new one, or a changed one: that keeps what the person has already chosen against. */
export function withAnswer(
  answers: readonly Answer[],
  stored: HijriInputs,
  m: MonthRef,
  start: string
): Answer[] {
  const country = stored.country;
  if (!country) return [...answers];
  const isIt = (a: Answer) => a.country === country && monthKey(a) === monthKey(m);
  const kept = answers.find(isIt)?.kept;
  const answer: Answer = { country, year: m.year, month: m.month, start };
  return [...answers.filter((a) => !isIt(a)), kept ? { ...answer, kept } : answer];
}

/** The answers, kept beside the announcement the person was shown. Any other one is still to be chosen about. */
export function keepAnswers(
  answers: readonly Answer[],
  stored: HijriInputs,
  { month, announced }: Difference
): Answer[] {
  const seen = `${monthKey(month)}:${announced}`;
  return answers.map((a) =>
    a.country !== stored.country ||
    a.kept?.includes(seen) ||
    fits(startOf(a, a.start), startOf(month, announced))
      ? a
      : { ...a, kept: [...(a.kept ?? []), seen] }
  );
}

/** The answers without those that cannot be true beside the announcement of that month. */
export function followAnnouncement(
  answers: readonly Answer[],
  stored: HijriInputs,
  m: MonthRef
): Answer[] {
  const announced = announcedStart(stored, m);
  if (!announced) return [...answers];
  return answers.filter(
    (a) => a.country !== stored.country || fits(startOf(a, a.start), startOf(m, announced))
  );
}

/** The first days of Ramaḍān while the person has not said when it began: `thirtiethShaban` (30 Shaʿbān or the 1st),
 *  then `firstRamadan` (the 1st or the 2nd). */
export type OpenStart = 'thirtiethShaban' | 'firstRamadan';
/** Every way a day's Hijri date can be written as one of two. */
export type OpenDate = OpenDay | OpenStart;

export function openStart(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string
): OpenStart | null {
  const h = ummAlQura(day);
  if (h.month !== 9 || h.day > 2 || !isAsked(stored, answers, day)) return null;
  const inputs = withAnswers(stored, answers);
  if (announcedStart(inputs, { year: h.year, month: 9 })) return null;
  // Only where the date shown is one of the two, or it would seem to run backwards for an own number.
  const shown = resolveHijriDay({ ...inputs, day }).hijri;
  const isDay = (month: number, n: number) => shown.month === month && shown.day === n;
  if (h.day === 1) return isDay(8, 30) || isDay(9, 1) ? 'thirtiethShaban' : null;
  return isDay(9, 1) || isDay(9, 2) ? 'firstRamadan' : null;
}
