import {
  resolveHijriDay,
  ummAlQura,
  type HijriInputs,
  type MoonSightingRecord,
} from '@bustandeen/core';

import {
  answerableOn,
  comingQuestions,
  differenceOn,
  mayBeUnansweredEid,
  monthKey,
  openStart,
  parseAnswers,
  questionOn,
  withAnswer,
  withAnswers,
  type Answer,
} from '@/features/hijri/logic/answers';
import { mayBeEid, openDay } from '@/features/hijri/logic/openDay';
import { addDays } from '@/lib/days';

// A person who chose to be asked every month. Umm al-Qura: 1 Rajab 1448 is 2026-12-10, 1 Shaʿbān 2027-01-09,
// 1 Ramadan 2027-02-08 (both months before it have 30 days), Eid al-Fitr 2027-03-09, 1 Dhul Hijjah 2027-05-07.

const rec = (hijriMonth: number, startDate: string) =>
  ({ id: 'r', country: 'GB', hijriYear: 1448, hijriMonth, startDate }) as MoonSightingRecord;
const stored = (records: MoonSightingRecord[] = [], country = 'GB'): HijriInputs => ({
  manual: false,
  userOffset: 0,
  country,
  records,
});
const ans = (month: number, start: string, year = 1448): Answer => ({
  country: 'GB',
  year,
  month,
  start,
});
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
const hijriOn = (a: Answer[], day: string) =>
  resolveHijriDay({ ...withAnswers(stored(), a), day }).hijri;

describe('asked every month', () => {
  it('from the evening of the 29th to the 3rd, only when chosen', () => {
    const asked = (every: boolean) =>
      range('2026-12-20', 40).filter((d) => questionOn(stored(), [], d, d, every));
    expect(asked(false)).toEqual([]);
    expect(asked(true)).toEqual(['2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11']);
    // Friday evening: the Islamic day is already Saturday.
    expect(questionOn(stored(), [], '2027-01-09', '2027-01-08', true)).toEqual({
      month: { year: 1448, month: 8 },
      kind: 'dates',
      past: false,
      likely: ['2027-01-09', '2027-01-10'],
      others: ['2027-01-08', '2027-01-11'],
    });
    expect(questionOn(stored(), [], '2027-01-11', '2027-01-11', true)?.past).toBe(true);
    expect(questionOn(stored([], 'BD'), [], '2027-01-09', '2027-01-09', true)).toBeNull();
  });
  it('Muḥarram belongs to the next year', () => {
    const first = range('2027-05-25', 30).find((d) => ummAlQura(d).month === 1)!;
    expect(questionOn(stored(), [], first, first, true)?.month).toEqual({ year: 1449, month: 1 });
    const eve = addDays(first, -1);
    if (ummAlQura(eve).day === 30)
      expect(questionOn(stored(), [], eve, eve, true)?.month).toEqual({ year: 1449, month: 1 });
  });
  it('after a known month, both dates it leaves, and never "is Eid tomorrow" but for Eid', () => {
    const q = questionOn(stored(), [ans(8, '2027-01-09')], '2027-02-08', '2027-02-07', true);
    expect(q).toMatchObject({ kind: 'dates', likely: ['2027-02-07', '2027-02-08'], others: [] });
  });
  it('the date setting lists only the month that began last, and what was answered', () => {
    const listed = (a: Answer[], every: boolean) =>
      answerableOn(stored(), a, '2027-01-12', every).map(({ month }) => month.month);
    expect(listed([], false)).toEqual([]);
    expect(listed([], true)).toEqual([8]);
    expect(listed([ans(7, '2026-12-11')], true)).toEqual([7, 8]);
    expect(listed([ans(8, '2027-01-10')], false)).toEqual([8]);
  });
  it('keeps saved answers of every month, and no other number', () => {
    const all = Array.from({ length: 12 }, (_, i) => {
      const day = range('2026-06-10', 360).find((d) => {
        const h = ummAlQura(d);
        return h.day === 1 && h.month === i + 1;
      })!;
      return ans(i + 1, day, ummAlQura(day).year);
    });
    expect(parseAnswers(JSON.stringify(all))).toEqual(all);
    const wrong = [0, 13, 8.5].map((month) => ({ ...all[7], month }));
    expect(parseAnswers(JSON.stringify(wrong))).toEqual([]);
  });
  it('an announcement that differs is shown for a month they answered, not for one they did not', () => {
    const mine = [ans(8, '2027-01-10')];
    const month = (r: MoonSightingRecord[], a: Answer[]) =>
      differenceOn(stored(r), a, '2027-01-15')?.month.month;
    expect(month([rec(8, '2027-01-09')], mine)).toBe(8);
    expect(month([rec(8, '2027-01-10')], mine)).toBeUndefined();
    expect(month([rec(7, '2026-12-10')], mine)).toBeUndefined();
  });
});

describe('Ramadan and Eid beside an answer for an earlier month', () => {
  const named = (a: Answer[]) =>
    range('2027-02-06', 5).map((d) => {
      const h = hijriOn(a, d);
      return openStart(stored(), a, d) ?? `${h.day}/${h.month}`;
    });
  it('names the two dates that the answer leaves for the first of Ramadan', () => {
    // Shaʿbān from 9 January: Ramadan begins on 7 or 8 February. From the 10th: on the 8th or 9th.
    const both = ['thirtiethShaban', 'firstRamadan'];
    expect(named([ans(8, '2027-01-09')])).toEqual(['29/8', ...both, '2/9', '3/9']);
    expect(named([ans(8, '2027-01-10')])).toEqual(['28/8', '29/8', ...both, '2/9']);
  });
  it('a day that may be Eid is one, although the dates shown call it the 29th fast', () => {
    const a = [ans(8, '2027-01-10')];
    // Ramadan from 8 or 9 February, so Eid from 9 to 11 March; the date shown expects the 10th.
    expect(hijriOn(a, '2027-03-09')).toMatchObject({ month: 9, day: 29 });
    const days = (x: Answer[]) =>
      range('2027-03-06', 10)
        .filter((d) => mayBeUnansweredEid(withAnswers(stored(), x), d))
        .map((d) => d.slice(8));
    expect(days(a)).toEqual(['09', '10', '11']);
    // Settled by the first fast, which leaves it to `openDay`; nothing for a person without answers.
    expect(days([...a, ans(9, '2027-02-09')])).toEqual([]);
    expect(days([])).toEqual([]);
  });
  it('also when an announcement is entered that agrees with the answer', () => {
    const inputs = withAnswers(stored([rec(8, '2027-01-10')]), [ans(8, '2027-01-10')]);
    expect(mayBeUnansweredEid(inputs, '2027-03-09')).toBe(true);
    const adha = withAnswers(stored([rec(10, '2027-03-10')]), [ans(10, '2027-03-10')]);
    expect(mayBeEid(adha, '2027-05-16')).toBe(true);
    // Not for a person who never answered: they see their country's dates.
    expect(mayBeUnansweredEid(stored([rec(8, '2027-01-10')]), '2027-03-09')).toBe(false);
  });
  it('no fast is suggested where Eid al-Adha is not answered and may be a day sooner', () => {
    const a = [ans(10, '2027-03-10')]; // Dhul Hijjah from 7 or 8 May; the date shown expects the 8th.
    const sunday = '2027-05-16'; // shown as ʿArafah, but Eid if it began on the 7th
    expect(hijriOn(a, sunday)).toMatchObject({ month: 12, day: 9 });
    expect(mayBeEid(withAnswers(stored(), a), sunday)).toBe(true);
    expect(mayBeEid(withAnswers(stored(), [...a, ans(12, '2027-05-08')]), sunday)).toBe(false);
    expect(mayBeEid(withAnswers(stored(), a), '2027-05-15')).toBe(false);
  });
});

describe('the coming questions, for the evening reminder', () => {
  const coming = (a: Answer[], day: string, every = false) =>
    comingQuestions(stored(), a, day, every).map((c) => [
      c.evening,
      c.question.month.month,
      c.question.kind,
    ]);
  it('the evening before the first of the two likely dates', () => {
    expect(coming([], '2027-01-20')).toEqual([
      ['2027-02-07', 9, 'dates'],
      ['2027-03-08', 10, 'dates'],
    ]);
    // The first fast is known: the evening of the 29th fast.
    expect(coming([ans(9, '2027-02-09')], '2027-02-12')).toEqual([
      ['2027-03-09', 10, 'tomorrow'],
      ['2027-05-06', 12, 'dates'],
    ]);
    expect(coming([], '2027-01-01', true)[0]).toEqual(['2027-01-08', 8, 'dates']);
  });
  it('none where the app does not ask', () => {
    expect(comingQuestions(stored([], 'BD'), [], '2027-01-20', true)).toEqual([]);
    expect(comingQuestions(stored([rec(7, '2026-12-10')]), [], '2027-01-20', true)).toEqual([]);
  });
});

it('answering every month for 6 years: no day skipped or repeated, and each reminder finds its question', () => {
  // Always the earlier date, always the later one, by turns, and only now and then.
  const ways = [
    () => 0,
    () => 1,
    (i: number) => i % 2,
    (i: number) => (i % 3 ? 1 : 0),
    (i: number) => (i % 4 === 3 ? null : i % 2),
    (i: number) => (i % 5 ? null : 1),
  ];
  for (const way of ways) {
    let a: Answer[] = [];
    let i = 0;
    const from = '2026-12-01';
    const seen = new Set<string>();
    for (const day of range(from, 6 * 354)) {
      const q = questionOn(stored(), a, day, day, true);
      if (!q || seen.has(monthKey(q.month))) continue;
      seen.add(monthKey(q.month));
      const pick = way(i);
      i += 1;
      if (pick === null) continue;
      a = withAnswer(a, stored(), q.month, q.likely[pick] ?? q.likely[0]!);
      const h = hijriOn(a, a.at(-1)!.start);
      expect(h).toMatchObject({ day: 1, month: q.month.month, year: q.month.year });
    }
    expect(seen.size).toBeGreaterThan(70);
    const inputs = withAnswers(stored(), a);
    const days = range(from, 6 * 354).map((d) => resolveHijriDay({ ...inputs, day: d }).hijri);
    days.slice(1).forEach((h, n) => {
      const p = days[n]!;
      const ok =
        h.day === p.day + 1
          ? h.month === p.month && h.day <= 30
          : h.day === 1 && p.day >= 29 && h.month === (p.month % 12) + 1;
      if (!ok) throw new Error(`${addDays(from, n)} ${JSON.stringify(p)} -> ${JSON.stringify(h)}`);
    });
  }
});

it('one reminder for each month, and Home asks that month on its evening', () => {
  for (const back of [0, 30, 60]) {
    const day = addDays('2027-01-20', back);
    const months = comingQuestions(stored(), [], day, true).map((c) => {
      const onHome = questionOn(stored(), [], addDays(c.evening, 1), c.evening, true);
      expect(onHome).toEqual(c.question);
      return monthKey(c.question.month);
    });
    expect(new Set(months).size).toBe(months.length);
    expect(months.length).toBeGreaterThanOrEqual(3);
  }
});

it('openDay still names the possible 30th beside an earlier answer', () => {
  const inputs = withAnswers(stored(), [ans(8, '2027-01-10')]);
  expect(openDay(inputs, '2027-03-10')).toBe('thirtieth');
  expect(openDay(inputs, '2027-03-11')).toBe('maybeEid');
});
