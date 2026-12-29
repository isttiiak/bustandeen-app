import { addDays } from '@/lib/days';

import type { FastsShown } from '../components/RayhanahCards';
import type { RamadanPlan } from '../logic/expected';
import { daysFrom } from '../logic/record';
import type { CycleActive, CycleLog, CycleRecord } from '../types';

// The states of the approved pictures (P8-04), with the same made-up dates. Nobody's real days.

const log = (
  startDate: string,
  endDate: string | null,
  over: Partial<CycleLog> = {}
): CycleLog => ({
  id: startDate,
  type: 'hayd',
  startDate,
  endDate,
  startMark: null,
  endMark: null,
  lastExcusedDay: null,
  waiting: false,
  ...over,
});
const JAN = log('2027-01-17', '2027-01-23');
const DEC = log('2026-12-20', '2026-12-26');

const record = (over: Partial<CycleRecord>): CycleRecord => ({
  active: null,
  school: 'hanafi',
  schoolChosen: true,
  pregnancy: null,
  prediction: null,
  avgPeriodDays: 7,
  logs: [JAN, DEC],
  ...over,
});
const running = (start: string, today: string, over: Partial<CycleActive> = {}): CycleRecord => {
  const dayCount = daysFrom(start, today) + 1;
  const active: CycleActive = {
    type: 'hayd',
    startDate: start,
    dayCount,
    maxDays: 10,
    beyondMax: dayCount > 10,
    lastExcusedDay: null,
    stillGoingOn: null,
    waiting: false,
    ...over,
  };
  const { lastExcusedDay, waiting } = active;
  return record({ active, logs: [log(start, null, { lastExcusedDay, waiting }), JAN, DEC] });
};
const fasts = (from: string, to: string): FastsShown => {
  const dates: { date: string; done: boolean }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) dates.push({ date: d, done: false });
  return { left: dates.length, entered: 0, enteredLeft: 0, years: [{ year: 1448, dates }] };
};

export interface PreviewState {
  today: string;
  record: CycleRecord;
  fasts: FastsShown | null;
  offline?: boolean;
  sheet?: 'start' | 'end' | 'ghusl' | 'past' | 'edit' | 'settings';
  /** The first day chosen in the start sheet has a fast that is not settled. */
  fastOpen?: boolean;
  discreet?: boolean;
  plan?: RamadanPlan;
  fertile?: boolean;
}

export const STATES = {
  'off-days': {
    today: '2027-02-22',
    record: record({ logs: [log('2027-02-15', '2027-02-21'), JAN, DEC] }),
    fasts: fasts('2027-02-15', '2027-02-21'),
  },
  'on-days': {
    today: '2027-02-18',
    record: running('2027-02-15', '2027-02-18'),
    fasts: fasts('2027-02-15', '2027-02-18'),
  },
  'past-longest': {
    today: '2027-02-22',
    record: running('2027-02-12', '2027-02-22'),
    fasts: null,
  },
  offline: {
    today: '2027-02-15',
    record: running('2027-02-15', '2027-02-15', { waiting: true }),
    fasts: fasts('2027-02-15', '2027-02-15'),
    offline: true,
  },
  'first-visit': {
    today: '2027-02-15',
    record: record({ school: 'majority', schoolChosen: false, logs: [] }),
    fasts: null,
    sheet: 'start',
  },
  still: {
    today: '2027-02-23',
    record: running('2027-02-15', '2027-02-23'),
    fasts: fasts('2027-02-15', '2027-02-23'),
  },
  open: {
    today: '2027-02-22',
    record: running('2027-02-12', '2027-02-22', { lastExcusedDay: '2027-02-18' }),
    fasts: fasts('2027-02-12', '2027-02-18'),
  },
  expecting: {
    today: '2027-02-22',
    record: record({ pregnancy: { dueDate: '2027-07-12' } }),
    fasts: null,
  },
  // After the pictures of 2026-12-28: expected dates and the sheets.
  expected: {
    today: '2027-02-04',
    record: record({ prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 2 } }),
    fasts: null,
    plan: {
      spans: [{ from: '2027-02-14', to: '2027-02-20', firstFast: 7, lastFast: 13 }],
      fasts: 7,
    },
  },
  soon: {
    today: '2027-02-12',
    record: record({
      logs: [JAN],
      prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 0 },
    }),
    fasts: null,
    plan: {
      spans: [{ from: '2027-02-14', to: '2027-02-20', firstFast: 7, lastFast: 13 }],
      fasts: 7,
    },
  },
  calendar: {
    today: '2027-02-04',
    record: record({ prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 2 } }),
    fasts: null,
    fertile: true,
  },
  late: {
    today: '2027-02-17',
    record: record({ prediction: { nextStart: '2027-02-14', cycleDays: 28, basedOn: 2 } }),
    fasts: null,
  },
  empty: { today: '2027-02-04', record: record({ logs: [] }), fasts: null },
  start: { today: '2027-02-15', record: record({}), fasts: null, sheet: 'start', fastOpen: true },
  'start-majority': {
    today: '2027-02-15',
    record: record({ school: 'majority' }),
    fasts: null,
    sheet: 'start',
    fastOpen: true,
  },
  end: {
    today: '2027-02-21',
    record: running('2027-02-15', '2027-02-21'),
    fasts: null,
    sheet: 'end',
  },
  ghusl: {
    today: '2027-02-21',
    record: record({ logs: [log('2027-02-15', '2027-02-21'), JAN, DEC] }),
    fasts: null,
    sheet: 'ghusl',
  },
  edit: { today: '2027-02-22', record: record({}), fasts: null, sheet: 'edit' },
  past: { today: '2027-02-22', record: record({}), fasts: null, sheet: 'past' },
  settings: { today: '2027-02-22', record: record({}), fasts: null, sheet: 'settings' },
  'settings-new': {
    today: '2027-02-22',
    record: record({ school: 'majority', schoolChosen: false, logs: [] }),
    fasts: null,
    sheet: 'settings',
    discreet: true,
  },
} satisfies Record<string, PreviewState>;
