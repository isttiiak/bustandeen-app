import { kaffarahStart } from '@/features/fasting/logic/kaffarahStart';
import type { FastingSummary } from '@/features/fasting/types';

// The first day suggested for a kaffarah: the website's own cases (`kaffarahStart.test.ts`).

const TODAY = '2026-12-30';
const of = (
  profile: Partial<FastingSummary['profile']['kaffarah']>,
  count: Partial<FastingSummary['kaffarah']> = {}
) =>
  ({
    profile: { qadaOwed: 0, vows: [], kaffarah: { active: true, targetDays: 3, ...profile } },
    kaffarah: { completed: 0, currentRun: 0, runStale: false, runStart: null, ...count },
  }) as Pick<FastingSummary, 'profile' | 'kaffarah'>;

describe('kaffarahStart', () => {
  it('running without a start date: the first day of the latest run, broken or finished too', () => {
    const run = { runStart: '2026-12-20', currentRun: 0, runStale: true, completed: 3 };
    expect(kaffarahStart(of({}, run), 3, TODAY)).toEqual({ date: '2026-12-20', fromLog: true });
  });

  it('running with a start date: that date', () => {
    const s = of({ startDate: '2026-12-01' }, { runStart: '2026-12-20', currentRun: 1 });
    expect(kaffarahStart(s, 3, TODAY)).toEqual({ date: '2026-12-01', fromLog: false });
  });

  it('no kaffarah fast yet: today', () => {
    expect(kaffarahStart(of({}), 3, TODAY).date).toBe(TODAY);
  });

  it('stopped before it was finished: it goes on', () => {
    const s = of({ active: false, targetDays: 60 }, { runStart: '2026-12-10', currentRun: 20 });
    expect(kaffarahStart(s, 60, TODAY).date).toBe('2026-12-10');
  });

  it('after a finished or broken one, or for the other kind, a new one begins today', () => {
    const finished = of({ active: false }, { runStart: '2026-12-27', currentRun: 3 });
    expect(kaffarahStart(finished, 3, TODAY).date).toBe(TODAY);
    const broken = of({ active: false }, { runStart: '2026-11-01', runStale: true });
    expect(kaffarahStart(broken, 3, TODAY).date).toBe(TODAY);
    const oath = of({ startDate: '2026-12-01' }, { runStart: '2026-12-01', currentRun: 2 });
    expect(kaffarahStart(oath, 60, TODAY).date).toBe(TODAY);
  });
});
