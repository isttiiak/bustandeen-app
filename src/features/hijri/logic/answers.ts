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

/** The months everyone is asked about: Ramaḍān, Shawwāl (Eid al-Fiṭr) and Dhul Ḥijjah (Eid al-Aḍḥā). The other nine
 *  only for a person who chose every month. */
const MAIN: readonly number[] = [9, 10, 12];
export const isMainMonth = (month: number): boolean => MAIN.includes(month);

export interface MonthRef {
  year: number;
  /** 1 (Muḥarram) to 12. */
  month: number;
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
export const namedDay = (month: number, start: string): string =>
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
        Number.isInteger(a.month) &&
        a.month! >= 1 &&
        a.month! <= 12 &&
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

/** The month that is starting, from the evening of the 29th to its 3rd, Dhul Ḥijjah to its 8th (ʿArafah is the 9th).
 *  Null at any other time, and for the other nine months without `every`. */
export function startingMonth({ year, month, day }: HijriYmd, every = false): MonthRef | null {
  // The 30th is what the evening of the 29th shows, or a real 30th.
  const ref =
    day < 30
      ? { year, month }
      : month === 12
        ? { year: year + 1, month: 1 }
        : { year, month: month + 1 };
  if (!every && !isMainMonth(ref.month)) return null;
  return day >= 30 || day <= (month === 12 ? 8 : 3) ? ref : null;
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
 *  answers allow. `likely`: Umm al-Qura's date and the day after; once the month before is known, both dates that leaves
 *  (`afterKnown`). */
function startsOf(
  m: MonthRef,
  first: string,
  mine: readonly Answer[]
): { likely: string[]; others: string[]; afterKnown: boolean } {
  const rest = mine.filter((a) => monthKey(a) !== monthKey(m));
  const all = [-1, 0, 1, 2]
    .map((n) => addDays(first, n))
    .filter((s) => rest.every((a) => fits(startOf(a, a.start), startOf(m, s))));
  const index = (a: MonthRef) => a.year * 12 + a.month;
  const afterKnown = rest.some((a) => index(a) === index(m) - 1);
  const usual = [first, addDays(first, 1)];
  const near = afterKnown ? all : all.filter((s) => usual.includes(s));
  const likely = near.length ? near : all;
  return { likely, others: all.filter((s) => !likely.includes(s)), afterKnown };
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

/** What to ask on an Islamic day (`day`; `today`: the civil date), or null. `every`: about all twelve months. */
export function questionOn(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string,
  today: string,
  every = false
): Question | null {
  if (!isAsked(stored, answers, day)) return null;
  const inputs = withAnswers(stored, answers);
  // A date that runs behind Umm al-Qura's would ask only after a possible first day, so its 1st asks too.
  const uq = ummAlQura(day);
  const month =
    startingMonth(resolveHijriDay({ ...inputs, day }).hijri, every) ??
    (uq.day < 30 ? startingMonth(uq, every) : null);
  if (!month || announcedStart(inputs, month)) return null;
  const first = ummAlQuraStart(month, day);
  if (!first) return null;
  const { likely, others, afterKnown } = startsOf(
    month,
    first,
    answersFor(stored.country, answers)
  );
  const all = [...likely, ...others].sort();
  const [soonest] = all;
  const last = all.at(-1);
  // Not before the evening of the first day it can be.
  if (!soonest || !last || day < soonest) return null;
  const either = month.month === 10 && afterKnown && likely.length === 2;
  const kind =
    either && today < soonest ? 'tomorrow' : either && today === soonest ? 'today' : 'dates';
  return { month, kind, past: today >= namedDay(month.month, last), likely, others };
}

/** How far ahead the evening reminders are planned; renewed each time the app opens. */
const COMING_DAYS = 100;

/** The questions of the months that begin from an Islamic day on, each as Home asks it on the evening its first likely date
 *  can begin (`evening`, a civil day). One a month. None for a person who is not asked today. */
export function comingQuestions(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string,
  every = false
): { evening: string; question: Question }[] {
  if (!isAsked(stored, answers, day)) return [];
  const mine = answersFor(stored.country, answers);
  const out: { evening: string; question: Question }[] = [];
  for (let i = -3; i <= COMING_DAYS; i += 1) {
    const first = addDays(day, i);
    const h = ummAlQura(first);
    if (h.day !== 1 || (!every && !isMainMonth(h.month))) continue;
    const month: MonthRef = { year: h.year, month: h.month };
    const [soonest] = startsOf(month, first, mine).likely;
    if (!soonest || soonest < day) continue;
    const evening = addDays(soonest, -1);
    const question = questionOn(stored, answers, soonest, evening, every);
    if (question && monthKey(question.month) === monthKey(month)) out.push({ evening, question });
  }
  return out;
}

/** A month the person can answer for in the date setting, with every possible date and their answer. */
export interface Answerable {
  month: MonthRef;
  starts: string[];
  answer: Answer | null;
}

/** The months whose beginning can be known on `day`, and still matters, oldest first: those of the last 90 days. Of the
 *  other nine only the ones answered, and with `every` the latest. */
export function answerableOn(
  stored: HijriInputs,
  answers: readonly Answer[],
  day: string,
  every = false
): Answerable[] {
  const mine = answersFor(stored.country, answers);
  const out: Answerable[] = [];
  for (let i = -FOLLOWED_DAYS; i <= 3; i += 1) {
    const first = addDays(day, i);
    const h = ummAlQura(first);
    if (h.day !== 1) continue;
    const month: MonthRef = { year: h.year, month: h.month };
    const { likely, others } = startsOf(month, first, mine);
    const starts = [...likely, ...others].sort();
    const answer = mine.find((a) => monthKey(a) === monthKey(month)) ?? null;
    const offered = isMainMonth(month.month) || (every && i > -30);
    if (answer || (offered && starts[0] && starts[0] <= day)) out.push({ month, starts, answer });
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
  others: number[];
}

const seenAs = (r: MoonSightingRecord) =>
  `${monthKey({ year: r.hijriYear, month: r.hijriMonth })}:${r.startDate}`;
const against = (r: MoonSightingRecord) => (a: Answer) =>
  !fits(startOf(a, a.start), recordStart(r));

/** The announcements the person has not chosen about, each with the answers it does not fit. Of the other nine months only
 *  one they answered for as well. */
const undecided = (stored: HijriInputs, answers: readonly Answer[]) =>
  stored.records
    .filter((r) => r.country === stored.country && recordShift(r) !== null)
    .map((record) => ({ record, own: answersFor(stored.country, answers).filter(against(record)) }))
    .filter(
      ({ record, own }) =>
        (isMainMonth(record.hijriMonth) ||
          own.some((a) => a.year === record.hijriYear && a.month === record.hijriMonth)) &&
        own.some((a) => !a.kept?.includes(seenAs(record)))
    );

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
  const month: MonthRef = { year: record.hijriYear, month: record.hijriMonth };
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

/** The starts the person's country is known to have: announced, or answered. `inputs`: with their answers in them. */
const knownStarts = (inputs: HijriInputs): Answer[] =>
  inputs.records
    .filter((r) => r.country === inputs.country && recordShift(r) !== null)
    .map((r) => ({
      country: r.country,
      year: r.hijriYear,
      month: r.hijriMonth,
      start: r.startDate,
    }));

/**
 * The one day sooner that Eid can be than the days counted elsewhere: its month may have begun a day before Umm
 * al-Qura's. Rare, so it is told apart: by Umm al-Qura it is the 29th fast (`fitr`) or ʿArafah (`adha`). Null once the
 * month is known, or when a known month leaves no room for it. `inputs`: with the person's answers in them.
 */
export function earlyEid(inputs: PersonInputs, day: string): 'fitr' | 'adha' | null {
  const { year, month, day: n } = ummAlQura(day);
  const fitr = month === 9 && n === 29;
  if (!fitr && !(month === 12 && n === 9)) return null;
  // A record with an impossible date is not counted, as core does not use it either.
  const known = knownStarts(inputs);
  const isKnown = (m: number) => known.some((a) => a.year === year && a.month === m);
  if (isKnown(month) || (fitr && isKnown(10))) return null;
  const first = addDays(day, 1 - n);
  const { likely, others } = startsOf({ year, month }, first, known);
  if (![...likely, ...others].includes(addDays(first, -1))) return null;
  return fitr ? 'fitr' : 'adha';
}

/** Whether this day may be Eid or Tashrīq where the person is, although their dates say otherwise: they answered for an
 *  earlier month, but not for Ramaḍān and Shawwāl, or not for Dhul Ḥijjah, and it may have begun a day sooner than those
 *  dates expect. By the two likely dates, as everywhere else. `inputs`: with their answers in them. */
export function mayBeUnansweredEid(inputs: PersonInputs, day: string): boolean {
  // `announced` is there once the person has answered. An answer that agrees with an announcement is that record.
  if (!inputs.announced) return false;
  const known = knownStarts(inputs);
  const h = ummAlQura(day);
  const isKnown = (month: number) => !!announcedStart(inputs, { year: h.year, month });
  const thisFirst = addDays(day, 1 - h.day);
  if (h.month === 12 && !isKnown(12)) {
    const { likely } = startsOf({ year: h.year, month: 12 }, thisFirst, known);
    return (
      day >= addDays(likely[0] ?? thisFirst, 9) && day <= addDays(likely.at(-1) ?? thisFirst, 12)
    );
  }
  if ((h.month !== 9 && h.month !== 10) || isKnown(9) || isKnown(10)) return false;
  const eve = addDays(thisFirst, -1);
  const first = h.month === 9 ? thisFirst : addDays(eve, 1 - ummAlQura(eve).day);
  const { likely } = startsOf({ year: h.year, month: 9 }, first, known);
  return day >= addDays(likely[0] ?? first, 29) && day <= addDays(likely.at(-1) ?? first, 30);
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
  const ending = h.month === 8 && h.day >= 29;
  if (!(ending || (h.month === 9 && h.day <= 3)) || !isAsked(stored, answers, day)) return null;
  const inputs = withAnswers(stored, answers);
  const month: MonthRef = { year: h.year, month: 9 };
  const first = ummAlQuraStart(month, day);
  if (!first || announcedStart(inputs, month)) return null;
  // The first of the two dates it can be: Umm al-Qura's, or what a known 1st of Shaʿbān leaves.
  const { likely, afterKnown } = startsOf(month, first, answersFor(stored.country, answers));
  const from = (afterKnown && likely[0]) || first;
  if (day !== from && day !== addDays(from, 1)) return null;
  // Only where the date shown is one of the two, or it would seem to run backwards for an own number.
  const shown = resolveHijriDay({ ...inputs, day }).hijri;
  const isDay = (month: number, n: number) => shown.month === month && shown.day === n;
  if (day === from) return isDay(8, 30) || isDay(9, 1) ? 'thirtiethShaban' : null;
  return isDay(9, 1) || isDay(9, 2) ? 'firstRamadan' : null;
}
