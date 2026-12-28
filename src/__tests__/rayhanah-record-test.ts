import { readRecord } from '@/features/rayhanah/api/record';
import {
  asksStillGoing,
  endedLately,
  lastDayQuestion,
  usualLength,
} from '@/features/rayhanah/logic/record';
import { withBrokenStarts } from '@/features/fasting/logic/fastsToMakeUp';
import { fastEpisodesAsShown, recordAsShown, type CycleOp } from '@/features/rayhanah/logic/writes';

// P8-03: her record as read, and with changes that wait to be sent laid over it. The questions are ports of the web's
// `utils/rayhanahState.test.ts` (v5.242.0).

const log = (startDate: string, endDate: string | null, over: Record<string, unknown> = {}) => ({
  _id: `id-${startDate}`,
  type: 'hayd',
  startDate,
  endDate,
  startMark: null,
  endMark: null,
  lastExcusedDay: null,
  ...over,
});
const server = (over: Record<string, unknown> = {}) =>
  readRecord({
    ok: true,
    active: null,
    madhab: 'hanafi',
    madhabChosen: true,
    prediction: { nextStart: '2027-03-15', avgCycleDays: 28, avgPeriodDays: 7, basedOnCycles: 2 },
    logs: [log('2027-01-17', '2027-01-23'), log('2026-12-20', '2026-12-26')],
    ...over,
  });
const running = (startDate: string, over: Record<string, unknown> = {}) =>
  server({
    active: { type: 'hayd', startDate, dayCount: 1, maxDays: 10, stillGoingOn: null, ...over },
    logs: [log(startDate, null, over), log('2027-01-17', '2027-01-23')],
  });
const op = <K extends CycleOp['kind']>(
  kind: K,
  body: Extract<CycleOp, { kind: K }>['body']
): CycleOp => ({ id: kind, kind, body }) as CycleOp;

describe('reading her record', () => {
  it('keeps what the first part shows and drops notes, moods and sharing', () => {
    const r = server({
      days: [{ date: '2027-01-18', flow: 'heavy', symptoms: ['cramps'], moods: ['low'] }],
      pregnancy: { active: true, dueDate: '2027-08-01' },
      partnerSync: { enabled: true, partnerUid: 'friend-1' },
    });
    expect(JSON.stringify(r)).not.toMatch(/heavy|cramps|low|friend-1/);
    expect(r.logs.map((l) => l.startDate)).toEqual(['2027-01-17', '2026-12-20']);
    expect(r.prediction).toEqual({ nextStart: '2027-03-15', cycleDays: 28, basedOn: 2 });
  });

  it('no estimate while one of her periods waits to be sent; the school alone changes none', () => {
    const past = op('past', {
      startDate: '2026-11-20',
      endDate: '2026-11-25',
      type: 'hayd',
      today: '2027-02-04',
    });
    expect(recordAsShown(server(), [past], '2027-02-04').prediction).toBeNull();
    const school = op('school', { madhab: 'majority' });
    expect(recordAsShown(server(), [school], '2027-02-04').prediction).not.toBeNull();
  });

  it.each([[false], [undefined], [null]])(
    'a school she never chose is not a choice (madhabChosen: %s)',
    (madhabChosen) => expect(server({ madhabChosen }).schoolChosen).toBe(false)
  );

  it('a period whose end cannot be read is left out, never shown as still going', () => {
    expect(server({ logs: [log('2027-01-17', 'soon')] }).logs).toEqual([]);
  });
});

describe('her waiting changes', () => {
  it('a period started offline shows at once, its days counted on later days too', () => {
    const start = op('start', { date: '2027-02-15', type: 'hayd', startMark: { slot: 'asr' } });
    const r = recordAsShown(server(), [start], '2027-02-15');
    expect(r.active).toMatchObject({ startDate: '2027-02-15', dayCount: 1, waiting: true });
    expect(r.logs[0]).toMatchObject({ id: null, endDate: null, waiting: true });
    expect(recordAsShown(server(), [start], '2027-02-18').active?.dayCount).toBe(4);
  });

  it('started and ended offline: nothing goes on, and the period is in her history', () => {
    const r = recordAsShown(
      server(),
      [
        op('start', { date: '2027-02-15', type: 'hayd' }),
        op('end', { date: '2027-02-20', endMark: { slot: 'dhuhr', enough: false } }),
      ],
      '2027-02-20'
    );
    expect(r.active).toBeNull();
    expect(r.logs[0]).toMatchObject({ startDate: '2027-02-15', endDate: '2027-02-20' });
  });

  it('a start the server already has (its answer was lost) is not there twice', () => {
    const r = recordAsShown(
      running('2027-02-15'),
      [op('start', { date: '2027-02-15', type: 'hayd' })],
      '2027-02-16'
    );
    expect(r.logs.filter((l) => l.endDate === null)).toHaveLength(1);
    expect(r.active?.waiting).toBe(false);
  });

  it('with a period open on another phone, a second start is not shown', () => {
    const r = recordAsShown(
      running('2027-02-14'),
      [op('start', { date: '2027-02-15', type: 'hayd' })],
      '2027-02-15'
    );
    expect(r.active?.startDate).toBe('2027-02-14');
  });

  it('a past period takes its place by date; the school asked with it counts at once', () => {
    const r = recordAsShown(
      server({ madhab: 'majority', madhabChosen: false }),
      [
        op('past', {
          startDate: '2027-01-02',
          endDate: '2027-01-06',
          type: 'hayd',
          today: '2027-02-15',
          madhab: 'hanafi',
        }),
      ],
      '2027-02-15'
    );
    expect(r.logs.map((l) => l.startDate)).toEqual(['2027-01-17', '2027-01-02', '2026-12-20']);
    expect(r).toMatchObject({ school: 'hanafi', schoolChosen: true });
  });

  it('a school waiting to be sent changes the longest days', () => {
    const r = running('2027-02-10');
    expect(recordAsShown(r, [], '2027-02-20').active?.beyondMax).toBe(true);
    const majority = [op('school', { madhab: 'majority' })];
    expect(recordAsShown(r, majority, '2027-02-20').active?.beyondMax).toBe(false);
  });

  it('an end before her chosen last excused day takes the choice back', () => {
    const r = recordAsShown(
      running('2027-02-10', { lastExcusedDay: '2027-02-19' }),
      [op('end', { date: '2027-02-18' })],
      '2027-02-21'
    );
    expect(r.logs[0]).toMatchObject({ endDate: '2027-02-18', lastExcusedDay: null });
  });
});

describe('the fasts her waiting changes took', () => {
  it.each([
    ['fajr', '2027-02-15'],
    ['asr', '2027-02-15'],
    // Begun after Maghrib: that day's fast had ended.
    ['maghrib', '2027-02-16'],
    ['isha', '2027-02-16'],
  ] as const)('began at %s: from %s', (slot, from) => {
    const start = op('start', { date: '2027-02-15', type: 'hayd', startMark: { slot } });
    expect(fastEpisodesAsShown([], [start])).toEqual([{ from, to: null }]);
  });

  it('ended on the evening it began after Maghrib: no fast taken', () => {
    expect(
      fastEpisodesAsShown(
        [],
        [
          op('start', { date: '2027-02-15', type: 'hayd', startMark: { slot: 'isha' } }),
          op('end', { date: '2027-02-15' }),
        ]
      )
    ).toEqual([]);
  });

  it('an end closes the running one only; a past period is added in its place', () => {
    const spans = [
      { from: '2027-02-08', to: '2027-02-09' },
      { from: '2027-03-01', to: null },
    ];
    expect(
      fastEpisodesAsShown(spans, [
        op('end', { date: '2027-03-06' }),
        op('past', {
          startDate: '2027-02-15',
          endDate: '2027-02-16',
          type: 'hayd',
          today: '2027-03-10',
        }),
      ])
    ).toEqual([
      { from: '2027-02-08', to: '2027-02-09' },
      { from: '2027-02-15', to: '2027-02-16' },
      { from: '2027-03-01', to: '2027-03-06' },
    ]);
  });

  it('days after her chosen last excused day stay open when the bleeding ends later', () => {
    const spans = [{ from: '2027-02-10', to: '2027-02-16' }];
    expect(fastEpisodesAsShown(spans, [op('end', { date: '2027-02-24' })])).toEqual(spans);
  });
});

describe('the edges of a waiting change', () => {
  it('ended before the last excused day she chose: the fasts stop at the end', () => {
    const spans = [{ from: '2027-02-10', to: '2027-02-20' }];
    const end: CycleOp = { id: 'e', kind: 'end', body: { date: '2027-02-18' } };
    expect(fastEpisodesAsShown(spans, [end])).toEqual([{ from: '2027-02-10', to: '2027-02-18' }]);
  });

  it('began after Maghrib: that day is owed only when she did not complete its fast', () => {
    const spans = [{ from: '2027-02-11', to: null }];
    const owed = (broken: boolean) => withBrokenStarts(spans, ['2027-02-10'], () => broken);
    expect(owed(true)).toEqual([{ from: '2027-02-10', to: null }]);
    expect(owed(false)).toEqual(spans);
  });
});

describe('what her page asks', () => {
  it('without a chosen school the majority holds: asked from day 16, not on day 15 (D60)', () => {
    const none = { ...running('2027-02-10'), school: 'majority' as const, schoolChosen: false };
    expect(lastDayQuestion(recordAsShown(none, [], '2027-02-24'), '2027-02-24')).toBeNull();
    const asked = lastDayQuestion(recordAsShown(none, [], '2027-02-25'), '2027-02-25');
    expect(asked).toMatchObject({ dayCount: 16, maxDays: 15 });
  });

  const on = (r: ReturnType<typeof server>, today: string) => recordAsShown(r, [], today);

  it.each([
    ['hanafi', '2027-02-19', false],
    ['hanafi', '2027-02-20', true],
    ['majority', '2027-02-24', false],
    ['majority', '2027-02-25', true],
  ])('%s, from 10 February, on %s: the last excused day is asked %s', (madhab, today, asks) => {
    const r = on({ ...running('2027-02-10'), school: madhab as 'hanafi' }, today);
    expect(lastDayQuestion(r, today) !== null).toBe(asks);
  });

  it('nifas is asked about after 40 days, whatever the school', () => {
    const r = {
      ...running('2027-01-01', { type: 'nifas' }),
      logs: server({ logs: [log('2027-01-01', null, { type: 'nifas' })] }).logs,
    };
    expect(lastDayQuestion(on(r, '2027-02-09'), '2027-02-09')).toBeNull();
    expect(lastDayQuestion(on(r, '2027-02-10'), '2027-02-10')).toMatchObject({ usual: null });
  });

  it('her usual length is offered, and the running period does not count in it', () => {
    const r = on(running('2027-02-10'), '2027-02-20');
    expect(lastDayQuestion(r, '2027-02-20')).toMatchObject({ usual: 7, dayCount: 11 });
    expect(usualLength(server({ logs: [] }))).toBeNull();
  });

  it('"Is it still going?" from two days past her usual length, then every two days', () => {
    const r = running('2027-02-10');
    expect(asksStillGoing(on(r, '2027-02-17'), '2027-02-17')).toBe(false);
    expect(asksStillGoing(on(r, '2027-02-18'), '2027-02-18')).toBe(true);
    const said = running('2027-02-10', { stillGoingOn: '2027-02-17' });
    expect(asksStillGoing(on(said, '2027-02-18'), '2027-02-18')).toBe(false);
    expect(asksStillGoing(on(said, '2027-02-19'), '2027-02-19')).toBe(true);
    // Past the longest days the other question takes over.
    expect(asksStillGoing(on(r, '2027-02-20'), '2027-02-20')).toBe(false);
  });

  it('"Ended too early?" for three days, and not while a period goes on', () => {
    expect(endedLately(on(server(), '2027-01-26'), '2027-01-26')?.endDate).toBe('2027-01-23');
    expect(endedLately(on(server(), '2027-01-27'), '2027-01-27')).toBeNull();
    expect(endedLately(on(running('2027-01-25'), '2027-01-25'), '2027-01-25')).toBeNull();
  });
});
