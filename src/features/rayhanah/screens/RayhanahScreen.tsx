import { Redirect, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAccountName, useProfileKnown } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { useRamadanWindow } from '@/features/fasting/hooks/useFastDayRule';
import { useFastDay } from '@/features/fasting/hooks/useFastingWrites';
import { useFastsToMakeUp } from '@/features/fasting/hooks/useFastsToMakeUp';
import { fastingWrites } from '@/features/fasting/store';
import { hijriOfDay } from '@/features/hijri/logic/inputs';
import { useHijriRev } from '@/features/hijri/store';
import { ApiError } from '@/lib/api/errors';
import { prefStore } from '@/lib/prefs';
import { useToast } from '@/ui/Overlays';

import type { LogEdit } from '../api/record';
import { RayhanahPage } from '../components/RayhanahPage';
import type { FastsShown } from '../components/RayhanahCards';
import { EditSheet } from '../components/EditSheet';
import { EndSheet } from '../components/EndSheet';
import { GhuslSheet } from '../components/GhuslSheet';
import { PastSheet } from '../components/PastSheet';
import { StartSheet } from '../components/StartSheet';
import { useFertileDaysChoice } from '../hooks/useHerChoices';
import { usePrivatePage } from '../hooks/usePrivatePage';
import { useCycleEdit, useRayhanah } from '../hooks/useRayhanah';
import { expectedPeriod, ramadanPlan } from '../logic/expected';
import { excusesOn, lastDayQuestion } from '../logic/record';
import type { EndBody, StartBody } from '../logic/writes';
import { cycleWrites } from '../store';
import type { CycleLog, School } from '../types';

const RAMADAN = 9;

/** The fasts of each Ramadan that still has one left, and the number she entered (web `RayhanahFastingMakeup`). */
function useFastsShown(): FastsShown | null {
  const [now] = useState(() => new Date());
  const { known, left, entered, enteredLeft, dates } = useFastsToMakeUp(now, { ownPage: true });
  const rev = useHijriRev();
  return useMemo(() => {
    if (!known || left === 0) return null;
    const byYear = new Map<number, { date: string; done: boolean }[]>();
    for (const d of dates) {
      const { year } = hijriOfDay(d.date, prefStore);
      byYear.set(year, [...(byYear.get(year) ?? []), d]);
    }
    const years = [...byYear]
      .map(([year, days]) => ({ year, dates: days }))
      .filter((y) => y.dates.some((d) => !d.done));
    return { left, entered, enteredLeft, years };
    // `rev`: a new moon record moves the Hijri year's edge; it is read from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [known, left, entered, enteredLeft, dates, rev]);
}

/** Her Rayhanah page (P8-04, web `pages/RayhanahCycle.tsx`). For sisters only, as on the website. */
export function RayhanahScreen() {
  const auth = useAuth();
  const profileKnown = useProfileKnown();
  const name = useAccountName();
  const her = useRayhanah();
  if (auth.status !== 'loading' && profileKnown && !her.female) return <Redirect href="/" />;
  return <Page her={her} name={name?.split(/\s+/)[0] ?? null} />;
}

function Page({ her, name }: { her: ReturnType<typeof useRayhanah>; name: string | null }) {
  usePrivatePage();
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const edit = useCycleEdit();
  const fasts = useFastsShown();
  const [fertile, setFertile] = useFertileDaysChoice();
  const [sheet, setSheet] = useState<'start' | 'end' | 'ghusl' | 'past' | null>(null);
  const [editing, setEditing] = useState<CycleLog | null>(null);
  const [startDate, setStartDate] = useState(her.today);
  const { record, today, dropped } = her;
  const close = () => setSheet(null);

  // The fast of the day she names as the first, asked about when it began after Maghrib: a day of Ramadan or a fast she
  // had planned, unless it is settled.
  const fast = useFastDay(startDate).data;
  const fastOpen = fast
    ? fast.status === 'intended'
    : hijriOfDay(startDate, prefStore).month === RAMADAN;

  const month = useRamadanWindow(today, true);
  const plan = record
    ? ramadanPlan(expectedPeriod(record, today), record.avgPeriodDays, month)
    : null;

  // A change the server refused for good: say so once.
  useEffect(() => {
    if (dropped === 0) return;
    toast.show(t('rayhanah.dropped'), 'warning');
    cycleWrites().dismissDropped();
  }, [dropped, toast, t]);

  const correct = (log: CycleLog | undefined, change: LogEdit | 'delete', done?: () => void) => {
    const failed = (offline: boolean) =>
      toast.show(t(offline ? 'salatTracker.needsConnection' : 'rayhanah.notSaved'), 'warning');
    // Only on this phone so far: it has to be sent before it can be corrected.
    if (!log?.id) return failed(true);
    edit.mutate(
      { id: log.id, edit: change },
      {
        onSuccess: done,
        onError: (e) =>
          failed(e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout')),
      }
    );
  };
  /** Saved on the phone first; only a phone that cannot write says no. */
  const save = (write: Promise<unknown>, then: () => void) =>
    void write.then(then, () => toast.show(t('rayhanah.notSaved'), 'warning'));

  const begin = (body: StartBody, keptFast: boolean | null) =>
    save(cycleWrites().startPeriod(body), () => {
      if (keptFast !== null)
        void fastingWrites()
          .logFast({
            date: body.date,
            category: fast?.category ?? 'ramadan',
            voluntaryKind: fast?.voluntaryKind,
            vowId: fast?.vowId,
            hijri: fast?.hijri,
            status: keptFast ? 'completed' : 'broken',
          })
          .catch(() => toast.show(t('rayhanah.notSaved'), 'warning'));
      close();
    });
  const end = (body: EndBody) => {
    // The ghusl steps follow the end of her excused days, not of bleeding that went on after them.
    const wasExcused = !!record?.active && excusesOn(record.active, body.date);
    save(cycleWrites().endPeriod(body), () => setSheet(wasExcused ? 'ghusl' : null));
  };
  const saveLastDay = (day: string, saved: () => void) => {
    const log = record && lastDayQuestion(record, today)?.log;
    const first = !!log && log.lastExcusedDay === null;
    correct(log, { lastExcusedDay: day }, () => {
      saved();
      // Her excused days are over from now on: the same steps as at the end of a period.
      if (first && log.endDate === null && day < today) setSheet('ghusl');
    });
  };
  const setSchool = (school: School) => save(cycleWrites().setSchool(school), () => undefined);
  const running = record?.logs.find((l) => l.endDate === null);
  return (
    <>
      <RayhanahPage
        record={record}
        today={today}
        name={name}
        offline={her.failed}
        waiting={her.waiting > 0}
        busy={edit.isPending}
        fasts={fasts}
        plan={plan}
        ramadanIn={month && !month.active && month.daysUntil > 0 ? month.daysUntil : null}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        onSettings={() => router.push('/rayhanah-settings')}
        onSchool={setSchool}
        onAgain={her.again}
        onStart={() => {
          setStartDate(today);
          setSheet('start');
        }}
        onEnd={() => setSheet('end')}
        onEditActive={running?.id && !her.failed ? () => setEditing(running) : null}
        onStillGoing={() => correct(running, { stillGoingOn: today })}
        onLastDay={saveLastDay}
        onReopen={(log) =>
          correct(log, { endDate: null }, () => toast.show(t('rayhanah.reopened'), 'success'))
        }
        onEdit={setEditing}
        onPast={() => setSheet('past')}
        onFasting={() => router.push('/fasting')}
        fertile={fertile}
        onFertile={setFertile}
      />
      {record ? (
        <>
          <StartSheet
            visible={sheet === 'start'}
            onClose={close}
            record={record}
            today={today}
            date={startDate}
            onDate={setStartDate}
            fastOpen={fastOpen}
            onBegin={begin}
          />
          <EndSheet
            visible={sheet === 'end'}
            onClose={close}
            active={record.active}
            school={record.school}
            schoolChosen={record.schoolChosen}
            onSchool={setSchool}
            today={today}
            onEnd={end}
          />
          <PastSheet
            visible={sheet === 'past'}
            onClose={close}
            record={record}
            today={today}
            onAdd={(body) => save(cycleWrites().addPast(body), close)}
          />
          <EditSheet
            record={record}
            log={editing}
            today={today}
            busy={edit.isPending}
            onSchool={setSchool}
            onSave={(change) =>
              correct(editing ?? undefined, change, () => {
                toast.show(
                  t(
                    change.endDate === null && editing?.endDate
                      ? 'rayhanah.reopened'
                      : 'rayhanah.edit.saved'
                  ),
                  'success'
                );
                setEditing(null);
              })
            }
            onDelete={() => correct(editing ?? undefined, 'delete', () => setEditing(null))}
            onClose={() => setEditing(null)}
          />
        </>
      ) : null}
      <GhuslSheet visible={sheet === 'ghusl'} onClose={close} />
    </>
  );
}
