import { fastDate, formatTime, nightDate, placeToday } from '@bustandeen/core';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { usePlaceLabel } from '@/features/home/hooks';
import { useOnce } from '@/features/moments/hooks';
import { ownActions } from '@/features/moments/ownActions';
import { getCacheOwner } from '@/lib/query';
import { useSavedPlace } from '@/features/place/store';
import { useReminderSettings } from '@/features/notifications/store';
import { useQuranToday } from '@/features/quran/hooks/useQuranToday';
import {
  useDiscreet,
  useFastExcused,
  useRayhanahExcuse,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { civil } from '@/features/events/logic/text';
import { discreetKind } from '@/features/rayhanah/logic/discreet';
import { useDhikrCredit } from '@/features/salat/hooks/useDhikrCredit';
import {
  useSalatDayLog,
  useSalatWrites,
  useTahajjudNight,
} from '@/features/salat/hooks/useSalatWrites';
import { countsAsPrayed, rowKind } from '@/features/salat/logic/display';
import { isDone, momentOfMark } from '@/features/salat/logic/moments';
import { MIN_RAKAT } from '@/features/salat/logic/nafl';
import { salatToday } from '@/features/salat/logic/salatDay';
import { tahajjudNight } from '@/features/salat/logic/tahajjud';
import {
  dayClock,
  isJumuah,
  planStatus,
  prayerTiming,
  ticksLost,
} from '@/features/salat/logic/tracker';
import { salatWrites } from '@/features/salat/store';
import { PRAYER_IDS, type PrayerId } from '@/features/salat/types';
import { useLang } from '@/features/settings/langStore';
import { useZikr, zikrStore } from '@/features/zikr/store';
import { addDays, counterDay } from '@/lib/days';
import { digits } from '@/lib/format';
import { IconButton } from '@/ui/Button';
import { haptic } from '@/ui/haptics';
import { OfflineNote } from '@/ui/Layout';
import { Rise, useReduceMotion } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { basisText, GuestCard, KEPT_MS, openNote, SourcesNote } from '../components/parts';
import { RamadanArch } from '../components/RamadanArch';
import { DaySteps, IftarCard, KhatamCard, NightCard, SuhoorCard } from '../components/RamadanDay';
import {
  LastTen,
  RamadanMonth,
  RamadanSalat,
  WorshipStrip,
  type SalatRow,
} from '../components/RamadanCards';
import { RamadanCountdown } from '../components/RamadanCountdown';
import { RamadanTimetable } from '../components/Timetable';
import { RAMADAN_REFS } from '../content/refs';
import {
  useFastDayRule,
  useFastTimes,
  useRamadanBasis,
  useRamadanWindow,
} from '../hooks/useFastDayRule';
import { useFastingNotices } from '../hooks/useFastingNotices';
import {
  useFastDay,
  useFastHistory,
  useFastingWrites,
  useTarawihShown,
} from '../hooks/useFastingWrites';
import { useMinute } from '../hooks/useMinute';
import { logsByDate } from '../logic/page';
import { daysWhere, fastClock, ramadanFasts, ramadanMoment } from '../logic/ramadan';
import { dayPart, khatamPace, skyAt, stepNow, type DayStep } from '../logic/ramadanDay';
import { fastingWrites } from '../store';

function Block({
  index,
  onY,
  children,
}: {
  index: number;
  /** Where the block starts in the page, for the tile that scrolls to it. */
  onY?: (y: number) => void;
  children: ReactNode;
}) {
  return (
    <Rise index={index} onLayout={onY ? (e) => onY(e.nativeEvent.layout.y) : undefined}>
      {children}
    </Rise>
  );
}

const errorName = (e: unknown) => (e instanceof Error ? e.name : 'unknown');

/**
 * The Ramadan page (P7-06, web `pages/RamadanTracker.tsx`), as approved in the P7-05 prototype. Three days are used
 * and never swapped (CLAUDE.md rule 5): the fast by core `fastDate`, tarawih and tahajjud by `nightDate`, and the five
 * prayers by the prayer date. Nafl by the Hijri day, giving and the Hijri-day offer (D41) wait for the server.
 */
export function RamadanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const kept = useOnce<string>(KEPT_MS);
  const lang = useLang();
  const signedIn = useAuth().status === 'signed_in';
  const female = useAccountGender() === 'female';
  const place = useSavedPlace();
  const placeLabel = usePlaceLabel();
  const now = useMinute();
  const reduce = useReduceMotion();
  const scroll = useRef<ScrollViewInstance>(null);
  const salatY = useRef(0);
  const num = (n: number | string) => digits(n, lang);

  const today = fastDate(now);
  const night = nightDate(now);
  const prayerDay = salatToday(now);
  const month = useRamadanWindow(today, true)!;
  const { open } = useFastDayRule(today);
  const moment = ramadanMoment(month, night);
  const live = moment.kind === 'in';
  const basis = useRamadanBasis(month);

  // The fasts and nights, with the person's unsent taps over the server's copy.
  const { ops } = useFastingWrites();
  const history = useFastHistory(90, live, now);
  const day = useFastDay(today);
  const nights = useTarawihShown(live);
  useFastingNotices();
  const byDate = signedIn ? logsByDate(undefined, history.data, ops, today) : {};
  const logOf = (date: string) =>
    !signedIn || date !== today || day.data === undefined ? byDate[date] : (day.data ?? undefined);
  const fasts = ramadanFasts(month, logOf);
  const prayedNights = new Set(signedIn ? nights.data : []);
  const tarawih = new Set(daysWhere(month, (d) => prayedNights.has(d)));
  // Once a read has failed (offline) the day can be logged: the retries are not waited for.
  const reading = signedIn && day.isLoading && day.failureCount === 0 && !logOf(today);

  // Her days, on screen only (rule 7).
  const isExcused = useFastExcused(now);
  const excusedToday = signedIn && isExcused(today);
  const excused = signedIn ? daysWhere(month, (d) => d <= today && isExcused(d)) : [];
  const salatExcuse = useRayhanahExcuse(prayerDay);
  const discreet = useDiscreet();
  const salatOff = signedIn && salatExcuse.wholeDay && !discreet;

  const todayTimes = useFastTimes(today);
  const tomorrowTimes = useFastTimes(addDays(today, 1));
  const yesterdayTimes = useFastTimes(addDays(today, -1));
  const part = todayTimes ? dayPart(now, todayTimes) : null;
  const sky = todayTimes ? skyAt(now, todayTimes, yesterdayTimes, tomorrowTimes) : null;
  const { suhoor: suhoorLeads } = useReminderSettings();
  const clock = todayTimes ? fastClock(now, todayTimes, tomorrowTimes) : null;
  const shownTimes = clock?.tomorrow ? tomorrowTimes : todayTimes;
  const isNight = !!todayTimes && (now >= todayTimes.maghrib || now < todayTimes.fajr);

  // The five prayers, by the Salat tab's own rules.
  const salat = salatWrites();
  const { dropped } = useSalatWrites(salat);
  const { data: salatLog, isError: salatError } = useSalatDayLog(prayerDay, salat);
  const prayers = useMemo(() => dayClock(prayerDay, now, place), [prayerDay, now, place]);
  // Tahajjud by the Salat tab's rule: until Isha it is still last night's, unlike tarawih.
  const tahajjudOf = useMemo(
    () => tahajjudNight(prayerDay, true, now),
    // `place`: a new saved place moves Isha and Fajr.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [prayerDay, now, place]
  );
  const { data: tahajjud } = useTahajjudNight(tahajjudOf.night, salat);
  const credit = useDhikrCredit(salatLog, prayerDay, prayerDay);
  useEffect(() => {
    if (dropped > 0) {
      toast.show(t('salatWrites.dropped'), 'warning');
      salat.dismissDropped();
    }
  }, [dropped, toast, t, salat]);

  const quran = useQuranToday(now).data;
  const zikr = useZikr();
  useFocusEffect(
    useCallback(() => {
      zikrStore().refreshDay();
    }, [])
  );

  const header = (
    <View className="flex-row items-center gap-2">
      <IconButton
        icon="chevron-start"
        label={t('common.back')}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
        {t('ramadan.title')}
      </Text>
      <IconButton
        icon="sliders"
        label={t('fasting.settingsTitle')}
        onPress={() => router.push('/fasting-settings')}
        testID="fasting-settings-open"
      />
    </View>
  );
  const timetable = (
    <RamadanTimetable
      month={month}
      today={today}
      basis={basis}
      place={placeLabel}
      onSetPlace={() => router.push('/place')}
      lang={lang}
      showBasis={moment.kind !== 'before'}
    />
  );

  if (moment.kind === 'before') {
    return (
      <Screen key="before" scroll>
        {header}
        <RamadanCountdown
          window={month}
          basis={basisText(t, basis, lang, true)}
          // While today may still be Eid or a fast, next year's table would only confuse.
          timetable={open === 'maybeEid' ? null : timetable}
          note={open === 'maybeEid' ? openNote(t, open) : null}
          onFasting={() => router.push('/fasting')}
          onQuran={() => router.push('/quran')}
          lang={lang}
        />
      </Screen>
    );
  }

  const { fast, night: nightNo } = moment;
  const eve = fast === 0;
  // Until Shawwāl is announced the 30th is only possible: its day and its night say so.
  const onThe30th = open === 'thirtieth';
  const nightOnly30 = !!month.possible30 && nightNo === 30;
  const total = month.possible30 && !onThe30th ? 29 : month.days.length;

  /** Runs a change for a signed-in person; a guest is told what an account keeps. */
  const save = (message: 'fasting.guestTap' | 'salatTracker.guestTap', change: () => void) =>
    signedIn ? change() : toast.show(t(message));
  const failed = (message: 'saveFail' | 'clearFail' | 'tarawihFail') => (e: unknown) => {
    console.error('Ramadan change not queued', errorName(e));
    toast.show(t(`fasting.toast.${message}`), 'warning');
  };
  const logFast = () =>
    save('fasting.guestTap', () => {
      haptic('success');
      void fastingWrites()
        .logFast({ date: today, category: 'ramadan', status: 'completed' })
        .catch((e: unknown) => {
          kept.stop();
          failed('saveFail')(e);
        });
      kept.play(today);
    });
  const removeFast = () => void fastingWrites().clearFast(today).catch(failed('clearFail'));
  const tarawihDone = prayedNights.has(night);
  const toggleTarawih = () =>
    save('salatTracker.guestTap', () => {
      void fastingWrites()
        .setTarawih({ night, tarawih: !tarawihDone })
        .catch(failed('tarawihFail'));
    });

  const salatFailed = (e: unknown) => {
    console.error('Salat mark not queued', errorName(e));
    toast.show(t('salatWrites.dropped'), 'warning');
  };
  const mark = (id: PrayerId, s: 'done' | 'kaza') => {
    const plan = planStatus(
      { signedIn, date: prayerDay, isToday: true, log: salatLog, clock: prayers, now: new Date() },
      id,
      s === 'done' ? 'completed' : 'kaza'
    );
    if (plan.kind === 'guest') return toast.show(t('salatTracker.guestTap'));
    if (plan.kind === 'tooEarly') return toast.show(t('salatTracker.tooEarly'), 'warning');
    // Home's number of today rolls once when the person is back there.
    const m = momentOfMark(salatLog, plan.vars, plan.allDone);
    const takeBack = m?.counts ? ownActions.note('salat') : undefined;
    // And so does the light of all five.
    if (m?.all) ownActions.goalReached('salat', getCacheOwner(), prayerDay);
    else if (!isDone(plan.vars.status)) ownActions.goalLost('salat', getCacheOwner(), prayerDay);
    for (const type of ticksLost(salatLog?.prayers[id], plan.vars.status)) credit(id, type, false);
    void salat.markPrayer(plan.vars).catch((e: unknown) => {
      takeBack?.();
      if (m?.all) ownActions.goalLost('salat', getCacheOwner(), prayerDay);
      salatFailed(e);
    });
    if (plan.allDone) haptic('success');
  };
  const tahajjudDone = !!tahajjud?.entry;
  const toggleTahajjud = () =>
    save('salatTracker.guestTap', () => {
      const at = new Date();
      const done = !tahajjudDone;
      void salat
        .setTahajjud({
          night: tahajjudOf.night,
          done,
          rakat: tahajjud?.entry?.rakat ?? MIN_RAKAT,
          // The moment is kept only when it is marked that night, from Isha to Fajr (the Salat tab's rule).
          ...(done && tahajjudOf.tonight ? { at: at.toISOString(), date: placeToday(at) } : {}),
        })
        .catch((e: unknown) => {
          console.error('Tahajjud not queued', errorName(e));
          toast.show(t('tahajjud.fail'), 'warning');
        });
    });

  const rows: SalatRow[] = PRAYER_IDS.map((id) => {
    const entry = salatLog?.prayers[id];
    const hers = salatExcuse.wholeDay || salatExcuse.prayers.includes(id);
    const kind = rowKind(entry, {
      // Today's prayer date only, so never a past day's kinds.
      isToday: true,
      isPastDay: false,
      counting: false,
      timing: prayerTiming(id, prayers, now),
      excused: hers && !discreet,
      joinedEarly: !!entry?.jam,
    });
    return {
      id,
      name: isJumuah(prayerDay, id, female, entry)
        ? t('salatNames.jumuah')
        : t(`prayerTimes.${id}`),
      // Discreet mode draws an excused prayer as done from its time on, as the website does. Nothing is saved.
      kind: hers && discreet ? discreetKind(kind) : kind,
      fixed: hers && discreet,
    };
  });
  const done = rows.filter((r) => countsAsPrayed(r.kind)).length;
  const nafl = salatLog?.nafl;
  const rakat = nafl?.completed ? (nafl.rakat ?? 0) : 0;
  const clockText = (d: Date) => num(formatTime(d));
  /** Not read yet is not zero; a guest has none. */
  const amount = (n: number | undefined, goal: number) =>
    n === undefined && signedIn ? '-' : goal ? `${num(n ?? 0)}/${num(goal)}` : num(n ?? 0);

  // The one thing of this hour. On her days nothing is asked of the fast or the salat (discreet mode looks as always).
  const fastOff = excusedToday && !discreet;
  const tahajjudTonight = tahajjudOf.night === night;
  const daysLeft = month.days.filter(
    (d) => d.date >= counterDay(now) && d.date !== month.possible30
  ).length;
  const khatam = quran?.khatam;
  const pace = khatam ? khatamPace(khatam.read, khatam.today, daysLeft) : null;
  const prayersLeft = PRAYER_IDS.filter((id) => {
    const timing = prayerTiming(id, prayers, now);
    return timing === 'future' || timing === 'current';
  }).length;
  const step =
    part && nightNo !== null && !fastOff && !salatOff ? stepNow(part, tarawihDone) : null;
  const stepsDone = new Set<DayStep>();
  if (tarawihDone) stepsDone.add('tarawih');
  if (tahajjudTonight && tahajjudDone) stepsDone.add('tahajjud');
  // From Maghrib the steps are the next day's: its reading and its iftar have not come.
  if (part !== 'night' || !isNight) {
    if (pace && pace.done >= pace.target) stepsDone.add('quran');
    if (fasts.get(fast) === 'completed') stepsDone.add('iftar');
  }
  const nowCard =
    part === 'suhoor' && !fastOff ? (
      <SuhoorCard
        tahajjud={salatOff || !tahajjudTonight ? null : tahajjudDone}
        onTahajjud={toggleTahajjud}
        leads={suhoorLeads}
        onReminder={() => router.push('/fasting-settings')}
        lang={lang}
      />
    ) : part === 'day' && !fastOff && (quran || !signedIn) ? (
      <KhatamCard
        pace={pace}
        prayersLeft={prayersLeft}
        onRead={() => router.push('/quran/khatam-read')}
        onBegin={() => router.push('/quran/khatam')}
        lang={lang}
      />
    ) : part === 'iftar' && !fastOff ? (
      <IftarCard />
    ) : part === 'night' && nightNo !== null && !salatOff ? (
      <NightCard
        title={
          nightOnly30
            ? t('ramadan.sheetPossible30')
            : t('ramadanSalat.tarawihNight', { night: num(nightNo) })
        }
        tarawih={tarawihDone}
        onTarawih={toggleTarawih}
        tahajjud={tahajjudOf.tonight && tahajjudTonight ? tahajjudDone : null}
        onTahajjud={toggleTahajjud}
      />
    ) : null;

  return (
    <Screen
      key="in"
      scroll
      scrollRef={scroll}
      note={
        signedIn && salatError && !salatLog ? (
          <OfflineNote message={t('salatWrites.offline')} />
        ) : null
      }
    >
      {header}
      <Block index={0}>
        <RamadanArch
          title={
            eve
              ? t('ramadanSalat.tarawihNight', { night: num(1) })
              : t(onThe30th ? 'ramadan.possibleDay' : 'ramadan.dayLabel', { day: num(fast) })
          }
          sub={
            eve
              ? null
              : onThe30th
                ? openNote(t, 'thirtieth')
                : month.possible30
                  ? t('ramadan.ofDaysOpen', { a: num(29), b: num(30) })
                  : t('ramadan.ofDays', { total: num(total) })
          }
          total={total}
          year={month.hijriYear ?? 0}
          fasted={[...fasts.values()].filter((s) => s === 'completed').length}
          tarawih={tarawih.size}
          // The evening after the last fast has no suhoor to count to.
          times={
            clock && shownTimes && nightNo !== null
              ? {
                  suhoor: clockText(shownTimes.sehri),
                  iftar: clockText(shownTimes.maghrib),
                  clock,
                  sky,
                  nearIftar: part === 'iftar',
                }
              : null
          }
          only30={nightOnly30 && !onThe30th}
          longTitle={onThe30th}
          askPlace={!place}
          state={
            eve || (excusedToday && discreet)
              ? 'hidden'
              : excusedToday
                ? 'excused'
                : fasts.get(fast) === 'completed'
                  ? 'fasted'
                  : reading
                    ? 'reading'
                    : // Before Fajr today's fast has not begun: nothing to log yet.
                      todayTimes && now < todayTimes.fajr
                      ? 'hidden'
                      : 'open'
          }
          waiting={ops.some((o) => o.kind !== 'tarawih' && o.body.date === today)}
          doneText={
            open === 'thirtieth'
              ? t('fasting.mayAllahAccept')
              : t('ramadan.dayFasted', { day: num(fast) })
          }
          onSetPlace={() => router.push('/place')}
          kept={kept.on === today ? kept.id : null}
          onLog={logFast}
          onUnlog={removeFast}
          lang={lang}
        />
      </Block>
      {step ? <DaySteps now={step} done={stepsDone} /> : null}
      {nowCard}
      {nightNo !== null && nightNo >= 21 ? (
        <Block index={3}>
          <LastTen
            night={nightNo}
            isNight={isNight}
            total={month.days.length}
            open30={!!month.possible30}
            tarawih={tarawih}
            lang={lang}
          />
        </Block>
      ) : null}
      {signedIn ? null : <GuestCard onSignIn={() => router.push('/sign-in')} />}
      <Block index={1}>
        <WorshipStrip
          tiles={[
            {
              id: 'salat',
              label: t('ramadan.fardSalat'),
              value: salatOff ? '·' : `${num(done)}/${num(5)}`,
              hint: salatOff
                ? t('home.excused')
                : t(done === 5 ? 'ramadan.allFive' : 'ramadan.tapToLog'),
              onPress: () => scroll.current?.scrollTo({ y: salatY.current, animated: !reduce }),
            },
            {
              id: 'nafl',
              label: t('ramadan.naflRakahs'),
              value: salatOff ? '·' : num(rakat),
              hint: salatOff
                ? t('home.excused')
                : t(rakat ? 'ramadan.rakah' : 'ramadan.noneLoggedYet'),
              onPress: () => router.push('/salat'),
            },
            {
              id: 'quran',
              label: t('ramadan.quranToday'),
              value: amount(quran?.ayat, quran?.goal ?? 0),
              hint: t(
                !quran?.goal
                  ? 'ramadan.ayat'
                  : quran.ayat >= quran.goal
                    ? 'ramadan.goalMet'
                    : 'ramadan.keepReading'
              ),
              onPress: () => router.push('/quran'),
            },
            {
              id: 'zikr',
              label: t('ramadan.dhikrToday'),
              value: amount(zikr.todayTotal, zikr.goal.dailyTarget),
              hint: t(
                zikr.goal.dailyTarget && zikr.todayTotal >= zikr.goal.dailyTarget
                  ? 'ramadan.goalMet'
                  : 'ramadan.tapToCount'
              ),
              onPress: () => router.push('/zikr'),
            },
          ]}
          onRead={() => router.push('/quran')}
        />
      </Block>
      <Block index={2} onY={(y) => (salatY.current = y)}>
        <RamadanSalat
          rows={rows}
          done={done}
          excused={salatOff}
          discreet={discreet}
          tarawih={tarawihDone}
          tarawihWaiting={ops.some((o) => o.kind === 'tarawih' && o.body.night === night)}
          tahajjud={tahajjudDone}
          tahajjudNight={
            tahajjudOf.night === night
              ? null
              : t('tahajjud.nightOf', {
                  day: civil(tahajjudOf.night, lang, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                  }),
                })
          }
          night={nightNo}
          only30={nightOnly30}
          onMark={mark}
          onTarawih={toggleTarawih}
          onTahajjud={toggleTahajjud}
          onOpen={() => router.push('/salat')}
          lang={lang}
        />
      </Block>
      <Block index={4}>{timetable}</Block>
      <Block index={5}>
        <RamadanMonth
          days={month.days}
          possible30={month.possible30}
          today={fast}
          fasts={fasts}
          tarawih={tarawih}
          excused={excused}
          discreet={discreet}
          lang={lang}
        />
      </Block>
      <SourcesNote
        notes={[t('ramadan.ashraWeakTooltip')]}
        refs={[
          RAMADAN_REFS.suhoor,
          RAMADAN_REFS.iftar,
          RAMADAN_REFS.decree,
          RAMADAN_REFS.oddNights,
          RAMADAN_REFS.nightDua,
        ]}
      />
    </Screen>
  );
}
