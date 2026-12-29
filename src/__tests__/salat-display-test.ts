import {
  cardKind,
  countsAsPrayed,
  hasDetails,
  isAutoDone,
  isOverdue,
  pressedStatus,
  readsOwed,
  rowKind,
  shownPlace,
  tapResult,
  type RowContext,
} from '@/features/salat/logic/display';
import type { PrayerEntry } from '@/features/salat/types';

// P4-05: the rules every salat row follows (web SalatTracker, SalatPrayerRow and salatPrayerRowAuto.test.ts,
// v5.203.1), with the owner's rules for automatic marks (2026-12-06/07).

const today = (timing: RowContext['timing']): RowContext => ({
  isToday: true,
  isPastDay: false,
  counting: true,
  timing,
});
const past = (counting = true): RowContext => ({ isToday: false, isPastDay: true, counting });

describe('a prayer row on a past day', () => {
  it('an automatic Miss reads as automatic, with Miss pressed', () => {
    const kind = rowKind({ status: 'missed', auto: true }, past());
    expect(kind).toBe('autoMiss');
    expect(pressedStatus(kind)).toBe('missed');
    expect(readsOwed(kind)).toBe(true);
  });

  it("the person's own Miss is a plain Miss", () => {
    expect(rowKind({ status: 'missed' }, past())).toBe('miss');
  });

  it('unmarked with counting on: owed, but nothing is pressed (never Kaza)', () => {
    const kind = rowKind({ status: 'pending' }, past());
    expect(kind).toBe('owedUnlogged');
    expect(pressedStatus(kind)).toBeNull();
  });

  it('unmarked with counting off: neutral "Not logged", not owed', () => {
    const kind = rowKind({ status: 'pending' }, past(false));
    expect(kind).toBe('notLogged');
    expect(readsOwed(kind)).toBe(false);
    expect(pressedStatus(kind)).toBeNull();
  });

  it('unmarked after the server counted the day: not owed, and it says so', () => {
    for (const ctx of [past(), { ...past(), firstDayOpen: true }]) {
      const kind = rowKind({ status: 'pending' }, { ...ctx, settled: true });
      expect(kind).toBe('notCounted');
      expect(readsOwed(kind)).toBe(false);
      expect(pressedStatus(kind)).toBeNull();
      expect(countsAsPrayed(kind)).toBe(false);
      expect(hasDetails(kind)).toBe(false);
    }
  });

  it('a mark taken back says neither until the server has it: the prayer may be owed again', () => {
    expect(rowKind({ status: 'pending' }, { ...past(), settled: true, waiting: true })).toBe(
      'notLogged'
    );
  });

  it('never "not counted" with counting off, or on a date that still waits for an answer', () => {
    expect(rowKind(undefined, { ...past(false), settled: true })).toBe('notLogged');
    expect(
      rowKind(undefined, { isToday: false, isPastDay: false, counting: true, settled: true })
    ).toBe('notLogged');
  });

  it("a new person's first-day prayer is not owed", () => {
    expect(rowKind(undefined, { ...past(), firstDayOpen: true })).toBe('notLogged');
  });

  it('a date to confirm is not a past day: its prayers stay open and neutral', () => {
    expect(rowKind(undefined, { isToday: false, isPastDay: false, counting: true })).toBe(
      'notLogged'
    );
  });

  it('old rows that say prayed or mosque read as Done', () => {
    expect(rowKind({ status: 'prayed' as never }, past())).toBe('done');
    expect(rowKind({ status: 'mosque' as never }, past())).toBe('done');
  });
});

describe('a prayer row today', () => {
  it('a prayer whose time has not come is locked', () => {
    expect(rowKind(undefined, today('future'))).toBe('locked');
  });

  it('a prayer joined early can be logged before its time', () => {
    expect(rowKind({ status: 'completed', jam: 'taqdim' }, today('future'))).toBe('done');
    expect(rowKind(undefined, { ...today('future'), joinedEarly: true })).toBe('open');
  });

  it('before its time the card is locked whatever was saved, while the arch keeps the mark', () => {
    for (const status of ['completed', 'kaza', 'missed', 'pending'] as const) {
      const kind = rowKind({ status }, today('future'));
      expect(cardKind(kind, 'future', false)).toBe('locked');
      if (status !== 'pending') expect(kind).not.toBe('locked');
    }
    expect(cardKind('done', 'future', true)).toBe('done');
    expect(cardKind('excused', 'future', false)).toBe('excused');
    expect(cardKind('done', 'current', false)).toBe('done');
    expect(cardKind('done', undefined, false)).toBe('done');
  });

  it('unmarked today is open, never a Miss, even with its window closed', () => {
    const kind = rowKind({ status: 'pending' }, today('overdue'));
    expect(kind).toBe('open');
    expect(isOverdue(kind, 'overdue')).toBe(true);
    expect(readsOwed(kind)).toBe(false);
    expect(isOverdue(kind, 'current')).toBe(false);
  });

  it('Rayhanah: excused, counted with the prayed ones, no details', () => {
    const kind = rowKind({ status: 'pending' }, { ...today('earlier'), excused: true });
    expect(kind).toBe('excused');
    expect(countsAsPrayed(kind)).toBe(true);
    expect(hasDetails(kind)).toBe(false);
  });
});

describe('a tap on Done / Kaza / Miss', () => {
  it('tapping the pressed button clears it', () => {
    expect(tapResult({ status: 'completed', location: 'mosque' }, 'completed')).toEqual({
      status: 'pending',
    });
  });

  it('tapping Miss on an automatic Miss makes it the person’s own', () => {
    expect(tapResult({ status: 'missed', auto: true }, 'missed')).toEqual({ status: 'missed' });
  });

  it('tapping Done on an automatic Miss replaces it in one tap', () => {
    expect(tapResult({ status: 'missed', auto: true, missedReason: 'sleep' }, 'completed')).toEqual(
      { status: 'completed' }
    );
  });

  it('a new status keeps the moment of the first tap', () => {
    const entry: PrayerEntry = { status: 'pending', prayedAt: '2026-12-10T05:20:00.000Z' };
    expect(tapResult(entry, 'kaza')).toEqual({ status: 'kaza', prayedAt: entry.prayedAt });
  });
});

describe('"Auto-mark prayers" (web v5.207.0)', () => {
  it('a prayer the app marked is Done and counts, and says it was automatic', () => {
    const entry: PrayerEntry = { status: 'completed', auto: true };
    const kind = rowKind(entry, today('earlier'));
    expect(kind).toBe('done');
    expect(countsAsPrayed(kind)).toBe(true);
    expect(isAutoDone(entry, kind)).toBe(true);
  });

  it("the person's own Done, an automatic Miss and an excused prayer are not automatic Dones", () => {
    expect(isAutoDone({ status: 'completed' }, 'done')).toBe(false);
    expect(isAutoDone({ status: 'missed', auto: true }, 'autoMiss')).toBe(false);
    expect(isAutoDone({ status: 'completed', auto: true }, 'excused')).toBe(false);
  });

  it('an automatic mark without a place claims none; the person’s own reads as home', () => {
    expect(shownPlace({ status: 'completed', auto: true })).toBeUndefined();
    expect(shownPlace({ status: 'completed', auto: true, location: 'mosque' })).toBe('mosque');
    expect(shownPlace({ status: 'completed' })).toBe('home');
  });
});

describe('the hero count', () => {
  it('counts Done, Kaza and excused prayers, not a Miss', () => {
    expect(countsAsPrayed('done')).toBe(true);
    expect(countsAsPrayed('kaza')).toBe(true);
    expect(countsAsPrayed('autoMiss')).toBe(false);
    expect(countsAsPrayed('notLogged')).toBe(false);
  });
});
