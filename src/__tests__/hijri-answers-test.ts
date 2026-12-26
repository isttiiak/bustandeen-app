import {
  resolveHijriDay,
  ummAlQura,
  type HijriInputs,
  type MoonSightingRecord,
} from '@bustandeen/core';

import {
  answerableOn,
  differenceOn,
  followAnnouncement,
  isDisputedEid,
  keepAnswers,
  monthKey,
  openStart,
  parseAnswers,
  questionOn,
  withAnswer,
  withAnswers,
  type Answer,
  type AskedMonth,
} from '@/features/hijri/logic/answers';
import { mayBeEid, openDay } from '@/features/hijri/logic/openDay';
import { addDays } from '@/lib/days';

// The person's own answers, in a country nobody enters announcements for. Umm al-Qura: 1 Ramadan 1448 is 2027-02-08
// (Shaʿbān has 30 days), Eid al-Fitr 2027-03-09, 1 Dhul Hijjah 2027-05-07, so Eid al-Adha 2027-05-16.

const rec = (hijriMonth: number, startDate: string, country = 'GB') =>
  ({ id: 'r', country, hijriYear: 1448, hijriMonth, startDate }) as MoonSightingRecord;
const stored = (
  records: MoonSightingRecord[] = [],
  over: Partial<HijriInputs> = {}
): HijriInputs => ({
  manual: false,
  userOffset: 0,
  country: 'GB',
  records,
  ...over,
});
const ans = (month: AskedMonth, start: string, over: Partial<Answer> = {}): Answer => ({
  country: 'GB',
  year: 1448,
  month,
  start,
  ...over,
});
const range = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));
/** The Islamic days with a question. By day, the civil date is the same. */
const asked = (s: HijriInputs, a: Answer[], from: string, n: number) =>
  range(from, n)
    .filter((d) => questionOn(s, a, d, d))
    .map((d) => d.slice(5));
const hijri = (s: HijriInputs, a: Answer[], day: string) => {
  const r = resolveHijriDay({ ...withAnswers(s, a), day });
  return { on: `${r.hijri.day}/${r.hijri.month}`, certain: r.certain };
};

describe('who is asked', () => {
  const eve = '2027-02-08';
  it('only where nobody enters the announcements', () => {
    expect(questionOn(stored(), [], eve, eve)).not.toBeNull();
    expect(questionOn(stored([], { country: null }), [], eve, eve)).toBeNull();
    // Bangladesh never, even with no record at all.
    expect(questionOn(stored([], { country: 'BD' }), [], eve, eve)).toBeNull();
    // Another country with an announcement from the last 90 days: not asked; an older one does not count.
    expect(questionOn(stored([rec(7, '2026-12-10')]), [], eve, eve)).toBeNull();
    expect(questionOn(stored([rec(4, '2026-09-12')]), [], eve, eve)).not.toBeNull();
    expect(questionOn(stored([rec(7, '2026-12-10', 'PK')]), [], eve, eve)).not.toBeNull();
  });
  it('also on an own number, which an answer then replaces in the app', () => {
    const own = stored([], { manual: true, userOffset: -1 });
    expect(questionOn(own, [], eve, eve)).not.toBeNull();
    expect(hijri(own, [ans(9, '2027-02-08')], '2027-02-08')).toEqual({ on: '1/9', certain: true });
  });
  it('an answer counts only in its own country, and never in Bangladesh', () => {
    const a = [ans(9, '2027-02-09')];
    expect(hijri(stored(), a, eve).on).toBe('30/8');
    expect(hijri(stored([], { country: 'FR' }), a, eve).on).toBe('1/9');
    expect(questionOn(stored([], { country: 'FR' }), a, eve, eve)).not.toBeNull();
    const bd = stored([], { country: 'BD' });
    expect(withAnswers(bd, [ans(9, '2027-02-09', { country: 'BD' })])).toBe(bd);
  });
});

describe('when it asks, and what', () => {
  it('Ramadan: from the evening of 29 Shaʿbān to the 3rd, with the two likely dates', () => {
    expect(asked(stored(), [], '2027-01-20', 40)).toEqual(['02-07', '02-08', '02-09', '02-10']);
    // Sunday evening: the Islamic day is already Monday.
    expect(questionOn(stored(), [], '2027-02-08', '2027-02-07')).toEqual({
      month: { year: 1448, month: 9 },
      kind: 'dates',
      past: false,
      likely: ['2027-02-08', '2027-02-09'],
      others: ['2027-02-07', '2027-02-10'],
    });
    expect(questionOn(stored(), [], '2027-02-10', '2027-02-10')?.past).toBe(true);
  });
  it('Eid after a known first fast: 29 or 30 days, in words that change with the day', () => {
    const a = [ans(9, '2027-02-09')];
    const kindOn = (day: string, today: string) => {
      const q = questionOn(stored(), a, day, today);
      return q && [q.kind, q.past, q.likely, q.others];
    };
    const both = ['2027-03-10', '2027-03-11'];
    expect(kindOn('2027-03-09', '2027-03-09')).toBeNull(); // the 29th fast, before Maghrib
    expect(kindOn('2027-03-10', '2027-03-09')).toEqual(['tomorrow', false, both, []]);
    expect(kindOn('2027-03-10', '2027-03-10')).toEqual(['today', false, both, []]);
    expect(kindOn('2027-03-11', '2027-03-10')).toEqual(['today', false, both, []]);
    expect(kindOn('2027-03-11', '2027-03-11')).toEqual(['dates', true, both, []]);
    expect(asked(stored(), a, '2027-02-09', 60)).toEqual(['03-10', '03-11', '03-12']);
  });
  it('Eid without a known first fast: dates, never "is Eid tomorrow"', () => {
    for (const today of ['2027-03-08', '2027-03-09'])
      expect(questionOn(stored(), [], '2027-03-09', today)).toMatchObject({
        kind: 'dates',
        likely: ['2027-03-09', '2027-03-10'],
        others: ['2027-03-08', '2027-03-11'],
      });
  });
  it('Eid al-Adha: to the 8th of the month, only dates that fit the answer for Eid al-Fitr', () => {
    expect(asked(stored(), [], '2027-04-20', 40).at(-1)).toBe('05-14');
    const q = questionOn(stored(), [ans(10, '2027-03-10')], '2027-05-08', '2027-05-08');
    // By the 1st of Dhul Ḥijjah: Sunday 16 and Monday 17 May, then Tuesday 18.
    expect(q).toMatchObject({ likely: ['2027-05-07', '2027-05-08'], others: ['2027-05-09'] });
  });
  it('nothing once answered, nor in any other month', () => {
    const a = [ans(9, '2027-02-09'), ans(10, '2027-03-11'), ans(12, '2027-05-08')];
    expect(asked(stored(), a, '2027-02-01', 330)).toEqual([]);
  });
});

it('every possible answer, over 12 years, gives its own dates with no day skipped or repeated', () => {
  let paths = 0;
  const nextQuestion = (a: Answer[], from: string) => {
    for (const day of range(from, 120)) {
      const q = questionOn(stored(), a, day, day);
      if (q) return q;
    }
    return null;
  };
  for (let year = 1448; year < 1460; year += 1) {
    const near = addDays('2027-01-15', Math.round((year - 1448) * 354.367));
    const start = range(near, 40).find((d) => ummAlQura(d).month === 8 && ummAlQura(d).day === 20)!;
    const walk = (a: Answer[], from: string) => {
      const q = nextQuestion(a, from);
      if (!q || q.month.year !== year) return;
      for (const s of [...q.likely, ...q.others]) {
        const next = withAnswer(a, stored(), q.month, s);
        expect(hijri(stored(), next, s)).toEqual({ on: `1/${q.month.month}`, certain: true });
        if (q.month.month === 12) {
          paths += 1;
          const days = range(start, 115).map(
            (d) => resolveHijriDay({ ...withAnswers(stored(), next), day: d }).hijri
          );
          days.slice(1).forEach((h, i) => {
            const p = days[i]!;
            const ok =
              h.day === p.day + 1
                ? h.month === p.month && h.day <= 30
                : h.day === 1 && p.day >= 29 && h.month === p.month + 1;
            if (!ok)
              throw new Error(
                `${JSON.stringify(next)} ${JSON.stringify(p)} -> ${JSON.stringify(h)}`
              );
          });
        } else walk(next, addDays(s, 5));
      }
    };
    walk([], start);
  }
  expect(paths).toBeGreaterThan(150);
});

describe('an own number, and the answers of another year', () => {
  const lastAdha = [ans(12, '2027-05-07')]; // on Umm al-Qura's date
  it('the date never seems to run backwards at the beginning of Ramadan', () => {
    const named = (userOffset: number) =>
      range('2027-02-06', 6).map((d) => {
        const s = stored([], { manual: true, userOffset });
        const { hijri: h } = resolveHijriDay({ ...s, day: d });
        return openStart(s, [], d) ?? `${h.day}/${h.month}`;
      });
    const both = ['thirtiethShaban', 'firstRamadan'];
    expect(named(0)).toEqual(['29/8', '30/8', ...both, '3/9', '4/9']);
    expect(named(-1)).toEqual(['28/8', '29/8', ...both, '2/9', '3/9']);
    expect(named(1)).toEqual(['30/8', '1/9', '2/9', '3/9', '4/9', '5/9']);
    expect(named(-2)).toEqual(['27/8', '28/8', '29/8', '30/8', '1/9', '2/9']);
  });
  it('a date that runs behind is asked from the first day it can be', () => {
    const behind = stored([], { manual: true, userOffset: -2 });
    expect(asked(behind, [], '2027-01-20', 40)[0]).toBe('02-08');
    // Eid is not asked before the 29th fast is over, although Umm al-Qura is there already.
    expect(asked(stored(), [ans(9, '2027-02-09')], '2027-03-01', 12)[0]).toBe('03-10');
  });
  it('a possible Eid later in the choices keeps the question in the present', () => {
    const q = (d: string) => questionOn(stored(), [], d, d)?.past;
    expect([q('2027-03-10'), q('2027-03-11')]).toEqual([false, true]);
  });
  it("last year's answer does not make this year's Eid sure", () => {
    const free = (a: Answer[]) =>
      range('2028-02-24', 8).filter((d) => mayBeEid(withAnswers(stored(), a), d));
    expect(free(lastAdha)).toEqual(free([]));
    expect(free([])).toContain('2028-02-28');
  });
});

describe('what an answer settles', () => {
  it('Eid is known, and no longer one of two days', () => {
    const first = [ans(9, '2027-02-09')];
    const open = (a: Answer[], d: string) => openDay(withAnswers(stored(), a), d);
    expect(open(first, '2027-03-10')).toBe('thirtieth');
    const eid10 = [...first, ans(10, '2027-03-10')];
    expect(open(eid10, '2027-03-10')).toBeNull();
    expect(hijri(stored(), eid10, '2027-03-10')).toEqual({ on: '1/10', certain: true });
    const eid11 = [...first, ans(10, '2027-03-11')];
    expect(hijri(stored(), eid11, '2027-03-10')).toEqual({ on: '30/9', certain: true });
  });
  it('the beginning of Ramadan is one of two days until then, only for a person who is asked', () => {
    const on = (s: HijriInputs, a: Answer[]) =>
      ['2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10'].map((d) => openStart(s, a, d));
    expect(on(stored(), [])).toEqual([null, 'thirtiethShaban', 'firstRamadan', null]);
    expect(on(stored(), [ans(9, '2027-02-08')])).toEqual([null, null, null, null]);
    expect(on(stored([], { country: 'BD' }), [])).toEqual([null, null, null, null]);
  });
});

const keep = (answers: Answer[], s: HijriInputs, day: string) =>
  keepAnswers(answers, s, differenceOn(s, answers, day)!);

describe('an announcement entered later', () => {
  const mine = [ans(9, '2027-02-09')];
  it('the same date: nothing to choose', () => {
    expect(differenceOn(stored([rec(9, '2027-02-09')]), mine, '2027-02-10')).toBeNull();
  });
  it('another date: the answer stays until the person chooses', () => {
    const s = stored([rec(9, '2027-02-08')]);
    expect(differenceOn(s, mine, '2027-02-10')).toEqual({
      month: { year: 1448, month: 9 },
      announced: '2027-02-08',
      own: { month: { year: 1448, month: 9 }, start: '2027-02-09' },
      others: [],
    });
    expect(hijri(s, mine, '2027-02-09').on).toBe('1/9');
    expect(followAnnouncement(mine, s, { year: 1448, month: 9 })).toEqual([]);
    // An answer given beside it is shown with it too. Kept: not asked again, unless the announcement itself changes.
    const fresh = withAnswer([], s, { year: 1448, month: 9 }, '2027-02-09');
    const kept = keep(fresh, s, '2027-02-10');
    expect(differenceOn(s, kept, '2027-02-10')).toBeNull();
    expect(differenceOn(stored([rec(9, '2027-02-10')]), kept, '2027-02-10')).not.toBeNull();
    expect(differenceOn(s, mine, '2027-03-11')).toBeNull(); // the month is over
  });
  it('a person who follows other dates is still asked, and an impossible announcement is left out', () => {
    // Announced: Ramadan 8 February, Eid 9 March. Theirs began on the 9th, so 9 March would be their 29th fast.
    const s = stored([rec(9, '2027-02-08'), rec(10, '2027-03-09')]);
    expect(hijri(s, mine, '2027-03-09').on).toBe('29/9');
    expect(questionOn(s, mine, '2027-03-10', '2027-03-09')?.kind).toBe('tomorrow');
  });
  it('an Eid that the first fast cannot lead to: both are shown, and no reminder to fast until then', () => {
    const s = stored([rec(10, '2027-03-09')]);
    expect(differenceOn(s, mine, '2027-03-09')).toEqual({
      month: { year: 1448, month: 10 },
      announced: '2027-03-09',
      own: { month: { year: 1448, month: 9 }, start: '2027-02-09' },
      others: [],
    });
    expect(isDisputedEid(s, mine, '2027-03-09')).toBe(true);
    expect(isDisputedEid(s, mine, '2027-03-08')).toBe(false);
    // Followed: the answer goes. Kept: said once, and the answer stands.
    expect(followAnnouncement(mine, s, { year: 1448, month: 10 })).toEqual([]);
    const kept = keep(mine, s, '2027-03-09');
    expect(differenceOn(s, kept, '2027-03-09')).toBeNull();
    expect(isDisputedEid(s, kept, '2027-03-09')).toBe(false);
    // Keeping it beside the first fast does not hide a later one about Eid.
    const both = stored([rec(9, '2027-02-08'), rec(10, '2027-03-09')]);
    const month = (a: Answer[]) => differenceOn(both, a, '2027-03-09')?.month.month;
    const first = keep(mine, both, '2027-03-01');
    expect(first[0]?.kept).toEqual([`${monthKey({ year: 1448, month: 9 })}:2027-02-08`]);
    expect(month(first)).toBe(10);
    expect(isDisputedEid(both, first, '2027-03-09')).toBe(true);
    // Nor does another date for the first fast, which keeps only what was chosen before.
    const changed = withAnswer(first, both, { year: 1448, month: 9 }, '2027-02-10');
    expect(month(changed)).toBe(10);
    expect(isDisputedEid(both, changed, '2027-03-09')).toBe(true);
    expect(changed[0]?.kept).toEqual(first[0]?.kept);
  });
  it('names the other answers that following would remove', () => {
    const s = stored([rec(10, '2027-03-09')]);
    const two = [ans(9, '2027-02-09'), ans(10, '2027-03-10')];
    expect(differenceOn(s, two, '2027-03-09')).toMatchObject({
      own: { month: { month: 10 } },
      others: [9],
    });
    expect(followAnnouncement(two, s, { year: 1448, month: 10 })).toEqual([]);
  });
  it('no sunnah fast is suggested on the announced Eid, whatever the answer says', () => {
    const own = [ans(10, '2027-03-10')];
    const late = stored([rec(10, '2027-03-11')]);
    expect(mayBeEid(withAnswers(stored(), own), '2027-03-11')).toBe(false);
    expect(mayBeEid(withAnswers(late, own), '2027-03-11')).toBe(true);
    expect(mayBeEid(withAnswers(late, keep(own, late, '2027-03-11')), '2027-03-11')).toBe(true);
  });
  it('one that fits the answer is used, and nothing is asked', () => {
    const s = stored([rec(10, '2027-03-10')]);
    expect(hijri(s, mine, '2027-03-10')).toEqual({ on: '1/10', certain: true });
    expect(questionOn(s, mine, '2027-03-10', '2027-03-10')).toBeNull();
  });
});

describe('the date setting', () => {
  it('offers the months that have begun, or may have, and still matter', () => {
    const keys = (d: string, a: Answer[] = []) =>
      answerableOn(stored(), a, d).map((x) => monthKey(x.month));
    expect(keys('2027-01-15')).toEqual([]);
    expect(keys('2027-02-06')).toEqual([]);
    expect(keys('2027-02-07')).toEqual(['1448-9']);
    expect(keys('2027-03-09', [ans(9, '2027-02-09')])).toEqual(['1448-9']);
    expect(keys('2027-03-10', [ans(9, '2027-02-09')])).toEqual(['1448-9', '1448-10']);
    expect(answerableOn(stored(), [ans(9, '2027-02-09')], '2027-02-20')[0]).toMatchObject({
      starts: ['2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10'],
      answer: { start: '2027-02-09' },
    });
  });
});

it('keeps only answers it can use', () => {
  const good = ans(9, '2027-02-09');
  const raw = [
    good,
    null,
    { ...good, month: 7 },
    { ...good, start: 'x' },
    { ...good, start: '2027-03-01' },
  ];
  expect(parseAnswers(JSON.stringify(raw))).toEqual([good]);
  expect(parseAnswers('{')).toEqual([]);
  expect(parseAnswers(undefined)).toEqual([]);
});
