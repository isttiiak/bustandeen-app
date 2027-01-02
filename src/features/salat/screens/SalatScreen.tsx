import { formatTime, placeToday } from '@bustandeen/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';

import { SignInSheet } from '@/features/auth/components/SignInSheet';
import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { civil } from '@/features/events/logic/text';
import { formatHijri } from '@/features/hijri/logic/format';
import { hijriOfDay } from '@/features/hijri/logic/inputs';
import { useHijriRev, useHijriToday, useMoonOpen } from '@/features/hijri/store';
import { ownActions } from '@/features/moments/ownActions';
import { useSavedPlace } from '@/features/place/store';
import {
  useDiscreet,
  useExcusedDates,
  useExcuseReading,
  useRayhanahExcuse,
  useShownDone,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { discreetKind } from '@/features/rayhanah/logic/discreet';
import { useLang } from '@/features/settings/langStore';
import { ApiError } from '@/lib/api';
import { digits } from '@/lib/format';
import { PREF_KEYS, prefStore } from '@/lib/prefs';
import { useCacheOwner } from '@/lib/query';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { EmptyState, OfflineNote } from '@/ui/Layout';
import { CardLight } from '@/ui/Moments';
import { Rise } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { ConfirmDays } from '../components/ConfirmDays';
import { JourneyCard } from '../components/JourneyCard';
import { KazaDebtCard } from '../components/KazaDebtCard';
import { MonthCalendar } from '../components/MonthCalendar';
import { NaflCard } from '../components/NaflCard';
import { PrayerCard } from '../components/PrayerCard';
import { SalatHero, type HeroMark } from '../components/SalatHero';
import { SalatLegend } from '../components/SalatLegend';
import { TahajjudCard } from '../components/TahajjudCard';
import { WeekStrip } from '../components/WeekStrip';
import { useDhikrCredit } from '../hooks/useDhikrCredit';
import { useSalatDebtCounting, useSalatDebtEdit } from '../hooks/useSalatDebtEdit';
import { useAutoMarkFollow } from '../hooks/useAutoMarkFollow';
import { useAutoMark, useSalatAnalytics, useSalatDebt } from '../hooks/useSalatReads';
import { useSalatMoment } from '../hooks/useSalatMoment';
import { useSalatDayLog, useSalatWrites, useTahajjudNight } from '../hooks/useSalatWrites';
import { useTrip } from '../hooks/useTrip';
import {
  canOpenDay,
  countsByDate,
  isRealDate,
  missedDays,
  shiftMonth,
  stripDates,
} from '../logic/calendar';
import { planDebtEdit, readNoteSeen, showCountingNote } from '../logic/debt';
import { type DhikrTick } from '../logic/dhikr';
import { cardKind, countsAsPrayed, rowKind, type RowKind } from '../logic/display';
import {
  EMPTY_NAFL,
  MIN_RAKAT,
  naflChoices,
  planNaflToggle,
  planNaflType,
  planTypeRakat,
  totalRakat,
  typeRakat,
  type NaflPlan,
  type RakatOverrides,
} from '../logic/nafl';
import { salatOpenDay, salatToday } from '../logic/salatDay';
import { ALL_AT, isDone, momentOfMark } from '../logic/moments';
import { confirmGroups, firstDayOpen, isCounting, isPastDay, waitingFrom } from '../logic/status';
import { tahajjudNight } from '../logic/tahajjud';
import {
  dayClock,
  finalEndOf,
  isBrothersFriday,
  isJumuah,
  offsetDate,
  planLocation,
  planMissedReason,
  planStatus,
  planTick,
  ticksLost,
  prayerTiming,
} from '../logic/tracker';
import type { UpdatePrayerVars } from '../logic/writes';
import { journeyDayOn } from '../logic/trip';
import { salatWrites } from '../store';
import { PRAYER_IDS, type NaflType, type PrayerId } from '../types';

// The Salat tab (task P4-06): the day's arch with a leaf per prayer and a card per prayer with Done / Kaza / Miss,
// on the server's log with the person's unsent marks laid over it (P4-04). The rules are the website's
// (`SalatTracker`, `useSalatTrackerState`, `useSalatPrayerHandlers`, v5.203.1); the design is the approved P4-05.

/** No bottom edge: the tab bar below already keeps clear of the system bar. */
const EDGES = ['top', 'left', 'right'] as const;
/** Web key (device only): the first day the tracker goes back to. Absent: no limit. */
const NO_DATES: ReadonlySet<string> = new Set();
const START_KEY = 'bustandeen_salat_start_date';

function Block({ index, children }: { index: number; children: ReactNode }) {
  return (
    <Rise index={index} className="gap-3">
      {children}
    </Rise>
  );
}

/** The time each minute, and the prayer date it falls on. On return to the app the screen follows the prayer
 *  date if it was showing the one that just ended (web `visibilitychange`), never while it is on screen. */
function useSalatClock() {
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState(() => salatToday());
  const openedOn = useRef(salatToday());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const today = salatToday();
      setNow(new Date());
      if (today === openedOn.current) return;
      const was = openedOn.current;
      openedOn.current = today;
      setSelected((d) => (d === was ? today : d));
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return { now, selected, setSelected };
}

export function SalatScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const router = useRouter();
  const auth = useAuth();
  const signedIn = auth.status === 'signed_in';
  const female = useAccountGender() === 'female';
  const place = useSavedPlace();
  const { now, selected, setSelected } = useSalatClock();
  const [expanded, setExpanded] = useState<PrayerId | null>(null);
  const [debtOpen, setDebtOpen] = useState(false);
  const [askSignIn, setAskSignIn] = useState(false);
  const [naflOpen, setNaflOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calMonth, setCalMonth] = useState(() => salatToday().slice(0, 7));
  const [overrides, setOverrides] = useState<RakatOverrides>({});
  const owner = useCacheOwner();
  const setCounting = useSalatDebtCounting();
  const [noteSeen, setNoteSeen] = useState(() =>
    readNoteSeen(prefStore.getString(PREF_KEYS.kazaNoteSeen))
  );

  const today = salatToday(now);
  const isToday = selected === today;
  const start = prefStore.getString(START_KEY) ?? null;

  // A day opened from elsewhere (the analytics heatmap, web `/salat?date=`): never after today or before the
  // salat start. Read once per value, then the person moves freely.
  const { date: dateParam } = useLocalSearchParams<{ date?: string }>();
  const [routeDate, setRouteDate] = useState<string | undefined>(undefined);
  if (dateParam !== routeDate) {
    setRouteDate(dateParam);
    if (dateParam && isRealDate(dateParam) && canOpenDay(dateParam, today, start)) {
      setSelected(dateParam);
      setExpanded(null);
      setCalendarOpen(false);
    }
  }

  const writes = salatWrites();
  const { ops, dropped } = useSalatWrites(writes);
  const { data: log, isLoading, isError, dataUpdatedAt } = useSalatDayLog(selected, writes);
  const { data: debt } = useSalatDebt();
  // Dates that wait for an auto-mark check-in are neither done nor missed (web `waits`).
  const { data: autoMark } = useAutoMark();
  const waitsFrom = waitingFrom(autoMark);
  const willMarkAt = useAutoMarkFollow(autoMark, now);
  // The week strip and calendar dots (web `useSalatAnalytics(7, today)`): the last 7 and 90 prayer dates.
  const { data: week } = useSalatAnalytics(7, now);
  const counts = useMemo(() => countsByDate(week?.calendarData), [week]);
  const setDebt = useSalatDebtEdit();
  // Her days, on screen only (rule 7). Discreet mode draws her excused prayers as ordinary ones (web `useDiscreet`).
  const excuse = useRayhanahExcuse(selected);
  const discreet = useDiscreet();
  const restDay = excuse.wholeDay && !discreet;
  const excusedDates = useExcusedDates();
  const shownDone = useShownDone(now);
  const drawnDone = (date: string, completed: number) =>
    discreet ? shownDone(date, completed) : completed;
  // Before her days are known a past day could be one of them: it is not called unlogged and gets no buttons.
  const reading = useExcuseReading();
  const dayRead = useExcuseReading(selected).known;
  const waits = signedIn && !isToday && !dayRead;
  const drawnCounts = new Map(
    [...counts].filter(([d]) => reading.known || d === today).map(([d, n]) => [d, drawnDone(d, n)])
  );
  // As far back as the calendar is known, but never before the salat start.
  const stripDays = useMemo(() => stripDates(today, start), [today, start]).map((date) => ({
    date,
    completed: drawnDone(date, counts.get(date) ?? 0),
    total: 5,
  }));
  const flowers = discreet ? NO_DATES : excusedDates.whole;
  const clock = useMemo(() => dayClock(selected, now, place), [selected, now, place]);
  // The journey says nothing about her days, so it shows the same on them and in discreet mode (web).
  const journeyDay = journeyDayOn(
    useTrip(),
    selected,
    isToday ? { at: now, starts: clock?.starts ?? {} } : undefined
  );
  // Tahajjud by night (rule 5): the night of the date on screen, or tonight's from Isha to Fajr.
  const { night, tonight } = useMemo(
    () => tahajjudNight(selected, isToday, now),
    // `place`: a new saved place moves Isha and Fajr.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [selected, isToday, now, place]
  );
  const { data: tahajjud } = useTahajjudNight(night, writes);
  const hijriToday = useHijriToday(now);
  // Tarawih is offered on the night of a possible 30th fast too.
  const ramadan = hijriToday.hijri.month === 9 || hijriToday.open === 'thirtieth';
  const { namedOf } = useMoonOpen(today);
  // The hero's Hijri date follows the person's offset and the moon-sighting records (web `getHijriDate`);
  // reading the version re-renders when either changes.
  useHijriRev();
  const hijriOf = (day: string) => hijriOfDay(day, prefStore);

  // A change the server refused for good: say so once (P4-04).
  useEffect(() => {
    if (dropped > 0) {
      toast.show(t('salatWrites.dropped'), 'warning');
      writes.dismissDropped();
    }
  }, [dropped, toast, t, writes]);

  const pastDay = isPastDay(selected, salatOpenDay(now), debt, waitsFrom);
  const counting = isCounting(debt);
  // The day was over when the server answered: it had counted it by then. Without an answer this is 1970.
  const settled = selected < salatOpenDay(new Date(dataUpdatedAt));
  const waiting = (id: PrayerId) =>
    ops.some((o) => o.kind === 'prayer' && o.body.date === selected && o.body.prayer === id);

  const kinds = Object.fromEntries(
    PRAYER_IDS.map((id) => {
      const hers = excuse.prayers.includes(id);
      const timing = isToday ? prayerTiming(id, clock, now) : undefined;
      const kind = rowKind(log?.prayers[id], {
        isToday,
        isPastDay: pastDay,
        counting,
        settled,
        waiting: waiting(id),
        firstDayOpen: firstDayOpen(debt, selected, id),
        timing,
        excused: hers && !discreet,
        joinedEarly: !!log?.prayers[id]?.jam,
      });
      if (!hers || !discreet) return [id, kind];
      // Only the time decides, never what was saved (web `excusedShownAs`).
      return [id, discreetKind(timing === 'future' ? 'locked' : kind)];
    })
  ) as Record<PrayerId, RowKind>;

  const name = (id: PrayerId) =>
    isJumuah(selected, id, female, log?.prayers[id])
      ? t('salatNames.jumuah')
      : t(`prayerTimes.${id}`);
  const stateLabel = (k: RowKind): string =>
    ({
      excused: t('salatTracker.excusedPrayer'),
      locked: t('salatTracker.notYet'),
      done: t('salatTracker.done'),
      kaza: t('salatTracker.kaza'),
      miss: t('salatTracker.miss'),
      autoMiss: t('salatTracker.autoMissed'),
      owedUnlogged: t('salatTracker.notLogged'),
      notCounted: t('app.salat.notCounted'),
      notLogged: t('salatTracker.notLogged'),
      open: t('salatTracker.nowTag'),
    })[k];
  const marks: HeroMark[] = PRAYER_IDS.map((id) => ({
    id,
    name: name(id),
    kind: kinds[id],
    state: stateLabel(kinds[id]),
  }));
  const prayed = PRAYER_IDS.filter((id) => countsAsPrayed(kinds[id])).length;

  const yesterday = offsetDate(today, -1);
  const title = isToday
    ? t('common.today')
    : selected === yesterday
      ? t('salatTracker.yesterday')
      : civil(selected, lang, { weekday: 'long' });
  const dateLine = civil(selected, lang, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const clockText = (d: Date | undefined) => (d ? digits(formatTime(d), lang) : undefined);

  /** Opens a day from the strip, the calendar, a confirm date or a quick-mark date. */
  const pick = (date: string) => {
    setSelected(date);
    setExpanded(null);
    setCalendarOpen(false);
  };
  const dayName = (date: string) =>
    date === today
      ? t('common.today')
      : date === yesterday
        ? t('salatTracker.yesterday')
        : civil(date, lang, { weekday: 'short', day: 'numeric', month: 'short' });
  const dayNumber = (date: string) => digits(Number(date.slice(8)), lang);
  const weekday = (date: string) => civil(date, lang, { weekday: 'narrow' });
  // Sunday first, as the website's calendar (2026-11-29 is a Sunday).
  const weekdays = Array.from({ length: 7 }, (_, i) => weekday(offsetDate('2026-11-29', i)));

  const send = (vars: UpdatePrayerVars, onFail?: () => void) => {
    void writes.markPrayer(vars).catch((e: unknown) => {
      onFail?.();
      console.error('Salat mark not queued', e instanceof Error ? e.name : 'unknown');
      toast.show(t('salatWrites.dropped'), 'warning');
    });
  };
  const { moment, play, stop } = useSalatMoment();
  const here = moment?.date === selected ? moment : null;
  /** The prayer whose Done has just completed the day, once the day shows it. */
  const fifth = here?.all && prayed === PRAYER_IDS.length ? here.prayer : null;
  const guest = () => setAskSignIn(true);
  const ctx = { signedIn, date: selected, isToday, log, clock, now: new Date() };

  const dhikr = useDhikrCredit(log, selected, today);

  const mark = (id: PrayerId, s: 'completed' | 'kaza' | 'missed') => {
    const plan = planStatus(ctx, id, s);
    if (plan.kind === 'guest') return guest();
    if (plan.kind === 'tooEarly') {
      toast.show(t('salatTracker.tooEarly'), 'warning');
      return;
    }
    // Leaving Done or Kaza: the server clears the ticks, so their counts are taken back.
    for (const type of ticksLost(log?.prayers[id], plan.vars.status)) dhikr(id, type, false);
    // In discreet mode the day looks as it does for everyone, so its light comes when it looks full.
    const othersDone =
      plan.allDone || (discreet && PRAYER_IDS.every((p) => p === id || countsAsPrayed(kinds[p])));
    const m = momentOfMark(log, plan.vars, othersDone);
    const takeBack = m?.counts && isToday ? ownActions.note('salat') : undefined;
    send(plan.vars, () => {
      takeBack?.();
      if (m?.all) ownActions.goalLost('salat', owner, selected);
      stop();
    });
    // Home shows the light of all five too, the next time it is opened on this prayer date.
    if (isToday && m?.all) ownActions.goalReached('salat', owner, selected);
    else if (!isDone(plan.vars.status)) ownActions.goalLost('salat', owner, selected);
    setExpanded(plan.expand);
    // All five done: the success pattern (doc 06 section 7), with the light when there is one.
    const allDone = () => haptic('success');
    if (m) play(m, selected, id, allDone);
    else stop();
    if (plan.allDone && !m?.all) allDone();
  };
  const onLocation = (id: PrayerId, location: Parameters<typeof planLocation>[2]) => {
    const plan = planLocation(ctx, id, location);
    if (plan.kind === 'guest') return guest();
    send(plan.vars);
  };
  // The day's nafl (web `useSalatNaflDebt`), sent for the date on screen.
  const nafl = log?.nafl ?? EMPTY_NAFL;
  const sendNafl = (plan: NaflPlan) => {
    setOverrides(plan.overrides);
    if (plan.expand !== undefined) setNaflOpen(plan.expand);
    void writes.setNafl({ ...plan.vars, date: selected }).catch((e: unknown) => {
      console.error('Nafl not queued', e instanceof Error ? e.name : 'unknown');
      toast.show(t('salatWrites.dropped'), 'warning');
    });
  };
  const onNaflDone = () => (signedIn ? sendNafl(planNaflToggle(nafl, overrides)) : guest());
  const onNaflType = (type: NaflType) =>
    signedIn ? sendNafl(planNaflType(nafl, type, overrides)) : guest();
  const onNaflRakat = (type: NaflType, delta: 1 | -1) =>
    signedIn ? sendNafl(planTypeRakat(nafl, type, delta, overrides)) : guest();

  // One night's Tahajjud (web `useSetTahajjud`): the moment is kept only when it is marked that night.
  const tahajjudRakat = tahajjud?.entry?.rakat ?? MIN_RAKAT;
  const saveTahajjud = (done: boolean, rakat: number) => {
    if (!signedIn) return guest();
    const at = new Date();
    void writes
      .setTahajjud({
        night,
        done,
        rakat,
        ...(done && tonight ? { at: at.toISOString(), date: placeToday(at) } : {}),
      })
      .catch((e: unknown) => {
        console.error('Tahajjud not queued', e instanceof Error ? e.name : 'unknown');
        toast.show(t('tahajjud.fail'), 'warning');
      });
  };
  const nightDay = civil(night, lang, { weekday: 'long', day: 'numeric', month: 'short' });
  const tahajjudEntry = tahajjud?.entry ?? null;
  const tahajjudNote = [
    tahajjudEntry?.at && tahajjudEntry.date
      ? t('tahajjud.prayedAt', {
          date: civil(tahajjudEntry.date, lang, {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
          time: digits(formatTime(new Date(tahajjudEntry.at)), lang),
        })
      : t('tahajjud.once'),
    tahajjud && tahajjud.currentStreak > 1
      ? t('tahajjud.streak', { n: digits(tahajjud.currentStreak, lang) })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const onTick = (id: PrayerId, type: DhikrTick, on: boolean) => {
    const plan = planTick(ctx, id, type, on);
    if (plan.kind === 'guest') return guest();
    dhikr(id, type, on);
    send(plan.vars);
  };
  const onReason = (id: PrayerId, reason: Parameters<typeof planMissedReason>[2]) => {
    const plan = planMissedReason(ctx, id, reason);
    if (plan.kind === 'guest') return guest();
    send(plan.vars);
  };

  // A count set by hand (web `commitDebtEdit`). Online only: offline it says so and nothing is kept.
  const onDebtCommit = (id: PrayerId, raw: string) => {
    const plan = planDebtEdit(id, debt?.owed[id] ?? 0, raw, signedIn);
    if (plan.kind === 'none') return;
    if (plan.kind === 'guest') return guest();
    setDebt.mutate(
      { prayer: plan.prayer, count: plan.count },
      {
        onError: (e) =>
          toast.show(
            t(isOffline(e) ? 'salatTracker.kazaDebtOffline' : 'salatTracker.kazaDebtFailed'),
            'warning'
          ),
      }
    );
  };
  const isOffline = (e: unknown) =>
    e instanceof ApiError && (e.kind === 'network' || e.kind === 'timeout');
  // "Count kaza debt" is online only (web): offline it says so and changes nothing.
  const onCounting = (on: boolean) =>
    setCounting.mutate(on, {
      onError: (e) =>
        toast.show(
          t(isOffline(e) ? 'salatTracker.needsConnection' : 'salatTracker.kazaCountingFail'),
          'warning'
        ),
    });
  const closeNote = () => {
    if (!owner) return;
    const next = [...noteSeen, owner];
    setNoteSeen(next);
    prefStore.setString(PREF_KEYS.kazaNoteSeen, JSON.stringify(next));
  };
  const noteShown =
    !!debt &&
    showCountingNote({
      signedIn,
      counting,
      since: debt.since,
      today,
      seen: !!owner && noteSeen.includes(owner),
    });
  const sinceText = (date: string) =>
    date === today
      ? t('common.today')
      : date === yesterday
        ? t('salatTracker.yesterday')
        : civil(date, lang, { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <Screen
      scroll
      edges={EDGES}
      note={signedIn && isError && !log ? <OfflineNote message={t('salatWrites.offline')} /> : null}
    >
      <View className="flex-row items-center gap-3">
        <Text variant="h1" className="flex-1">
          {t('app.tabSalat')}
        </Text>
        {signedIn ? (
          <IconButton
            icon="chart"
            label={t('salatAnalytics.title')}
            onPress={() => router.push('/salat-analytics')}
            testID="salat-analytics-open"
          />
        ) : null}
        {signedIn ? (
          <IconButton
            icon="sliders"
            label={t('salatSettings.title')}
            onPress={() => router.push('/salat-settings')}
            testID="salat-settings-open"
          />
        ) : null}
      </View>

      <Block index={0}>
        <SalatHero
          title={title}
          dateLine={dateLine}
          hijri={formatHijri(hijriOf(selected), lang, namedOf(selected))}
          marks={marks}
          prayed={prayed}
          hideMarks={waits}
          moment={here}
          lang={lang}
        />
      </Block>

      {/* The calendar stands beside the wheel; its old place at the top is kept for the journey (owner, 2026-12-29). */}
      <View className="flex-row items-center gap-2">
        <View className="min-w-0 flex-1">
          <WeekStrip
            days={stripDays}
            excused={flowers}
            known={signedIn && reading.known}
            since={debt?.since ?? null}
            selected={selected}
            today={today}
            weekday={weekday}
            dayNumber={dayNumber}
            num={(n) => digits(n, lang)}
            dayName={dayName}
            onPick={pick}
          />
        </View>
        {signedIn ? (
          <IconButton
            icon="calendar"
            label={t('salatTracker.openCalendar')}
            onPress={() => {
              setCalMonth(selected.slice(0, 7));
              setCalendarOpen((o) => !o);
            }}
            testID="open-calendar"
          />
        ) : null}
      </View>
      {signedIn && calendarOpen ? (
        <MonthCalendar
          month={calMonth}
          title={civil(`${calMonth}-15`, lang, { month: 'long', year: 'numeric' })}
          weekdays={weekdays}
          counts={drawnCounts}
          excused={flowers}
          since={debt?.since ?? null}
          selected={selected}
          today={today}
          start={start}
          dayNumber={dayNumber}
          dayName={dayName}
          onMonth={(d) => setCalMonth((m) => shiftMonth(m, d))}
          onPick={pick}
        />
      ) : null}

      {signedIn
        ? confirmGroups(debt).map(({ reason, dates }) => (
            <ConfirmDays
              key={reason}
              reason={reason}
              dates={dates}
              selected={selected}
              label={(d) => civil(d, lang, { weekday: 'long', day: 'numeric', month: 'short' })}
              onPick={(d) => {
                setSelected(d);
                setExpanded(null);
              }}
            />
          ))
        : null}

      {signedIn && journeyDay ? <JourneyCard day={journeyDay} lang={lang} /> : null}

      {signedIn ? null : (
        <Block index={1}>
          <Card className="gap-3 p-4">
            <View className="flex-row items-start gap-3">
              <Icon name="cloud" size={22} color="gold" />
              <View className="flex-1 gap-1">
                <Text weight="bold">{t('salatTracker.guestTitle')}</Text>
                <Text variant="small" tone="muted">
                  {t('salatTracker.guestBody')}
                </Text>
              </View>
            </View>
            <Button label={t('common.signIn')} onPress={() => router.push('/sign-in')} fill />
          </Card>
        </Block>
      )}

      {waits && !reading.reading ? (
        <Card testID="day-waits">
          <EmptyState
            icon={reading.failed ? 'warning' : 'offline'}
            title={t(reading.failed ? 'app.salat.dayNotLoaded' : 'app.salat.dayNeedsConnection')}
            action={
              <Button variant="secondary" label={t('common.retry')} onPress={reading.again} />
            }
          />
        </Card>
      ) : waits || (signedIn && isLoading && !log) ? (
        <View className="gap-3">
          {PRAYER_IDS.map((id) => (
            <Skeleton key={id} height={112} radius={20} />
          ))}
        </View>
      ) : (
        <Block index={1}>
          {PRAYER_IDS.map((id) => {
            const timing = isToday ? prayerTiming(id, clock, now) : undefined;
            const entry = log?.prayers[id] ?? { status: 'pending' as const };
            const kind = cardKind(kinds[id], timing, !!entry.jam);
            return (
              <View key={`${selected}-${id}`}>
                <PrayerCard
                  id={id}
                  name={t(`prayerTimes.${id}`)}
                  entry={entry}
                  kind={kind}
                  mark={kinds[id]}
                  fixed={discreet && excuse.prayers.includes(id) && kind === 'done'}
                  discreet={discreet}
                  marksAt={
                    isToday && !discreet && kind === 'open'
                      ? clockText(willMarkAt(id) ?? undefined)
                      : undefined
                  }
                  timing={timing}
                  start={isToday ? clockText(clock?.starts[id]) : undefined}
                  end={isToday ? clockText(clock?.ends[id]) : undefined}
                  finalEnd={isToday && clock ? clockText(finalEndOf(id, clock)) : undefined}
                  ishaLate={id === 'isha' && !!clock && now > clock.ends.isha}
                  jumuah={isJumuah(selected, id, female, entry)}
                  placeFixed={isBrothersFriday(selected, id, female) && entry.qasr !== true}
                  sisterFriday={
                    female && id === 'dhuhr' && new Date(`${selected}T12:00:00`).getDay() === 5
                  }
                  waiting={waiting(id)}
                  moment={here?.prayer === id ? here : null}
                  expanded={expanded === id}
                  onMark={(s) => mark(id, s)}
                  onToggle={() => setExpanded(expanded === id ? null : id)}
                  onLocation={(l) => onLocation(id, l)}
                  onReason={(r) => onReason(id, r)}
                  onTick={(type, on) => onTick(id, type, on)}
                />
                {/* The fifth is often Isha, far below the arch: the light goes round its own card too (owner, 2026-12-30). */}
                {fifth === id ? (
                  <CardLight key={here?.id} delay={ALL_AT} testID="fifth-light" />
                ) : null}
              </View>
            );
          })}
        </Block>
      )}

      {/* A whole Rayhanah day: the web hides Tahajjud, Nafl, the kaza card and its note too. */}
      {restDay || waits ? null : (
        <Block index={2}>
          <TahajjudCard
            heading={
              tonight
                ? t('tahajjud.tonight', { day: nightDay })
                : t('tahajjud.nightOf', { day: nightDay })
            }
            note={tahajjudNote}
            rakat={tahajjudRakat}
            done={!!tahajjudEntry}
            waiting={ops.some((o) => o.kind === 'tahajjud' && o.body.night === night)}
            onDone={() => saveTahajjud(!tahajjudEntry, tahajjudRakat)}
            onRakat={(r) => saveTahajjud(true, r)}
            lang={lang}
          />
          <NaflCard
            entry={nafl}
            total={totalRakat(nafl.types ?? [], overrides)}
            choices={naflChoices(nafl.types ?? [], ramadan)}
            rakatOf={(type) => typeRakat(type, overrides)}
            expanded={naflOpen}
            waiting={ops.some((o) => o.kind === 'nafl' && o.body.date === selected)}
            onDone={onNaflDone}
            onType={onNaflType}
            onRakat={onNaflRakat}
            onExpand={() => setNaflOpen((v) => !v)}
            lang={lang}
          />
        </Block>
      )}

      {noteShown && !restDay ? (
        <Card className="gap-3 p-4" testID="kaza-counting-note">
          <View className="flex-row items-start gap-3">
            <Icon name="info" size={20} color="gold" />
            <Text variant="small" className="flex-1">
              {t('salatTracker.kazaCountingNote')}
            </Text>
          </View>
          <View className="flex-row flex-wrap gap-2">
            <Button
              variant="secondary"
              label={t('salatTracker.kazaCountingNoteOpen')}
              onPress={() => router.push('/salat-settings')}
            />
            <Button
              variant="quiet"
              label={t('salatTracker.kazaCountingNoteClose')}
              onPress={closeNote}
            />
          </View>
        </Card>
      ) : null}

      {signedIn && debt && !restDay ? (
        <Block index={2}>
          <KazaDebtCard
            debt={debt}
            counting={counting}
            since={debt.since ? sinceText(debt.since) : null}
            names={
              Object.fromEntries(PRAYER_IDS.map((id) => [id, t(`prayerTimes.${id}`)])) as Record<
                PrayerId,
                string
              >
            }
            expanded={debtOpen}
            onToggle={() => setDebtOpen((v) => !v)}
            onCounting={onCounting}
            countingBusy={setCounting.isPending}
            onOpenSettings={() => router.push('/salat-settings')}
            onCommit={onDebtCommit}
            missed={missedDays(counts, salatOpenDay(now), excusedDates, waitsFrom, debt.since)}
            dayLabel={dayName}
            onPickDay={pick}
            selected={selected}
            lang={lang}
          />
        </Block>
      ) : null}

      {restDay ? null : <SalatLegend />}

      <SignInSheet visible={askSignIn} onClose={() => setAskSignIn(false)} feature="salat" />
    </Screen>
  );
}
