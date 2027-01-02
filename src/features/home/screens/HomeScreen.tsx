import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { setLang, useLang } from '@/features/settings/langStore';
import { useZikr, zikrStore } from '@/features/zikr/store';
import { setThemeMode } from '@/theme/ThemeProvider';
import { themeModes, type ThemeMode } from '@/theme/resolve';
import { haptic } from '@/ui/haptics';
import { Chip } from '@/ui/Inputs';
import { Rise } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { HeroFrame } from '../components/HeroFrame';
import { ArchInfo } from '../components/HeroParts';
import { PrayerTimeline } from '../components/PrayerTimeline';
import { CounterValue, QuickCard, TrackerValue } from '../components/QuickCards';
import { TodayTimeline, type TimelineItem } from '../components/TodayTimeline';
import {
  buildTimeline,
  canKazaFromHome,
  canMarkFromHome,
  timeOver,
  TIMELINE_PRAYERS,
  type TimelinePrayer,
} from '../logic/todayTimeline';
import { SkyHero } from '../components/SkyHero';
import { VerseCard } from '../components/VerseCard';
import { SetPlaceCard, ZoneMismatchCard } from '../components/PlaceCards';
import { heroInfo } from '../heroInfo';
import { useFocusedNow, useHomeDay, usePlaceLabel, useZoneMismatch } from '../hooks';
import { applySim, setProto, useProto } from '../proto';
import type { HomeDay, PrayerId } from '../schedule';
import { verseOfDay } from '../verses';
import { useTranslation } from 'react-i18next';
import { getCacheOwner } from '@/lib/query';
import { formatTime } from '@bustandeen/core';
import { useAuth } from '@/features/auth/store';
import { placeOf } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import { useDiscreet, useRayhanahExcuse } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { useGoalLight, useOwnRoll, useWaitingLight } from '@/features/moments/hooks';
import { ownActions } from '@/features/moments/ownActions';
import { useSalatMoment, type SalatMoment } from '@/features/salat/hooks/useSalatMoment';
import { useSalatDayLog, useSalatWrites } from '@/features/salat/hooks/useSalatWrites';
import { ALL_AT, ALL_FIVE_LATER, momentOfMark } from '@/features/salat/logic/moments';
import { prayerDateTimes, salatToday } from '@/features/salat/logic/salatDay';
import { dayClock, planStatus } from '@/features/salat/logic/tracker';
import { salatWrites } from '@/features/salat/store';

import { FastingHomeCard } from '@/features/fasting/components/FastingHomeCard';
import { useMinute } from '@/features/fasting/hooks/useMinute';
import { useCardFast, useTodayFast } from '@/features/fasting/hooks/useTodayFast';
import { useOnHome } from '@/features/home/sections';
import { useQuranSummary } from '@/features/quran/hooks/useQuranSummary';
import { AutoOfferCard } from '@/features/hijri/components/AutoOfferCard';
import { CountryChoiceCard } from '@/features/hijri/components/CountryChoice';
import { MonthQuestionCard } from '@/features/hijri/components/MonthQuestionCard';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriToday } from '@/features/hijri/store';
import { UpdateNotice } from '@/features/update/components/UpdateNotice';
import { calendarDay, counterDay, noonOf } from '@/lib/days';
import { digits } from '@/lib/format';

function Block({ index, children }: { index: number; children: ReactNode }) {
  return <Rise index={index}>{children}</Rise>;
}

/** The five prayers a day; sunrise is shown but not tracked. */
const TRACKED = 5;

/** The arch with its countdown: the one part that changes every second, so the page around it is not worked out again each time
 *  (owner's phone test of build 012: battery). */
function LiveHero({
  day,
  fasting,
  done,
  names,
  onToggle,
  moment,
}: {
  day: HomeDay;
  fasting: Parameters<typeof heroInfo>[4];
  done: Record<string, boolean>;
  names: Record<PrayerId, string>;
  onToggle: () => void;
  moment: SalatMoment | null;
}) {
  const lang = useLang();
  const { t } = useTranslation();
  const proto = useProto();
  const second = applySim(useFocusedNow(), proto.simMinutes, proto.simAt);
  const info = heroInfo(day, second, t, lang, fasting);
  const { prayers } = day;
  const tracked = prayers.filter((p) => p.tracked);
  // Minutes on the display clock, counted from the prayer date's midnight (schedule.ts); drawing only.
  const nowMinutes = day.nowMinutes + second.getSeconds() / 60;
  // The current prayer's window on the arc: from its start to where core ends it (Fajr ends at sunrise, ʿAṣr at sunset).
  const end = day.widget.asr?.end ?? day.widget.currentMandatoryEnd;
  const current = info?.kind === 'prayer' ? day.prayers.find((p) => p.id === info.currentId) : null;
  const window = current && end ? { start: current.minutes, end: day.toMinutes(end) } : null;
  // The latest prayer whose time has started, so the timeline keeps a "you are here" through a
  // forbidden time or a gap.
  const startedId = [...tracked].reverse().find((p) => p.minutes <= nowMinutes)?.id ?? null;
  return (
    <HeroFrame frame={proto.frame}>
      {proto.layout === 'a' ? (
        <ArchInfo info={info}>
          <PrayerTimeline
            prayers={prayers}
            nowMinutes={nowMinutes}
            currentId={startedId}
            done={done}
            names={names}
            onToggle={onToggle}
            doneLabel={t('home.timelineDone')}
            openHint={t('home.timelineOpenSalat')}
            moment={moment}
          />
        </ArchInfo>
      ) : (
        <SkyHero
          day={day}
          info={info}
          nowMinutes={nowMinutes}
          window={window}
          done={done}
          names={names}
          onToggle={onToggle}
          doneLabel={t('home.timelineDone')}
          openHint={t('home.timelineOpenSalat')}
          moment={moment}
          row={
            proto.prayerRow ? (
              <PrayerTimeline
                prayers={prayers}
                nowMinutes={nowMinutes}
                currentId={startedId}
                done={done}
                names={names}
                onToggle={onToggle}
                doneLabel={t('home.timelineDone')}
                openHint={t('home.timelineOpenSalat')}
                moment={moment}
              />
            ) : undefined
          }
        />
      )}
    </HeroFrame>
  );
}

function HomeBody() {
  const lang = useLang();
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const proto = useProto();
  // Whole minutes: only the arch needs the second, and has its own clock (`LiveHero`).
  const at = applySim(useMinute(), proto.simMinutes, proto.simAt);
  const minute = Math.floor(at.getTime() / 60_000);
  const now = useMemo(() => new Date(minute * 60_000), [minute]);

  // The real salat day (P4-15): the prayer date's log with queued marks laid over it, as on the Salat tab.
  const auth = useAuth();
  const signedIn = auth.status === 'signed_in';
  const place = useSavedPlace();
  const writes = salatWrites();
  const { ops } = useSalatWrites(writes);
  const salatDate = salatToday(now);
  const { data: log } = useSalatDayLog(salatDate, writes);
  const excuse = useRayhanahExcuse(salatDate);
  const discreet = useDiscreet();
  // The prayer date's times from core, so Isha after midnight is still open.
  const times = useMemo(() => prayerDateTimes(now), [now]);
  /** Discreet mode draws her excused prayers as done from their time on. Nothing is saved. */
  const drawnDone = (id: TimelinePrayer) =>
    discreet && excuse.prayers.includes(id) && !!times && times[id] <= now;
  const isDone = (id: TimelinePrayer) => {
    if (drawnDone(id)) return true;
    const st = log?.prayers[id]?.status;
    return st === 'completed' || st === 'kaza';
  };
  const done = Object.fromEntries(TIMELINE_PRAYERS.map((id) => [id, isDone(id)])) as Record<
    string,
    boolean
  >;
  // Real zikr data (local, task P2-zikr-counter).
  const zikr = useZikr();
  useFocusEffect(
    useCallback(() => {
      zikrStore().refreshDay();
    }, [])
  );

  // Today's āyāt and the streak on the counter day; a guest has none.
  const { data: quran } = useQuranSummary(now);

  const num = (n: number | string) => digits(n, lang);
  // The saved place's day from core (null with no place); the hero and the sheets read only this.
  const day = useHomeDay(now);
  const placeLabel = usePlaceLabel();
  const mismatch = useZoneMismatch(now);
  // Today's fast (P7-08): the hero's suhoor or iftar line, and the fasting card.
  const fast = useTodayFast(now);
  const cardFast = useCardFast(now, fast);
  const todayOnHome = useOnHome('today');
  const verseOnHome = useOnHome('verse');
  const clock = (d: Date) => num(formatTime(d));
  /** For the Prayer times card: the next prayer, by the minute. */
  const info = day ? heroInfo(day, now, t, lang, fast.fasting) : null;
  const prayers = day?.prayers ?? [];
  const tracked = prayers.filter((p) => p.tracked);
  const doneCount = tracked.filter((p) => done[p.id]).length;
  // The small lights: only after the person's own tap here, or for what they did on another page.
  const { moment, play, stop } = useSalatMoment();
  const doneRoll = useOwnRoll('salat', doneCount);
  const allDoneNow = !!moment?.all && doneCount === TRACKED;
  // All five completed on the Salat tab or the Ramadan page: their light once more here, the first time Home is opened.
  const showFive = useCallback(
    () => play(ALL_FIVE_LATER, salatDate, null, () => haptic('success')),
    [play, salatDate]
  );
  useWaitingLight('salat', salatDate, showFive, doneCount === TRACKED);
  const zikrRoll = useOwnRoll('zikr', zikr.todayTotal);
  const zikrLight = useGoalLight('zikr', zikr.day);
  const zikrMet = zikr.todayTotal >= zikr.goal.dailyTarget;
  const ayat = quran?.todayAyat ?? 0;
  const quranRoll = useOwnRoll('quran', ayat);
  const quranLight = useGoalLight('quran', counterDay(now));
  const quranMet = !!quran?.goalMet;
  const names = {
    fajr: t('prayerTimes.fajr'),
    sunrise: t('salatNames.sunrise'),
    dhuhr: t('prayerTimes.dhuhr'),
    asr: t('prayerTimes.asr'),
    maghrib: t('prayerTimes.maghrib'),
    isha: t('prayerTimes.isha'),
  } satisfies Record<PrayerId, string>;

  // The arch shows the day's marks; logging is in the card below it and on the Salat tab.
  const openSalat = () => router.navigate('/salat');

  // The prayer to mark here: the one that is on now (rules of the web `TodayTimeline`).
  const current: TimelineItem | null = useMemo(() => {
    if (!times) return null;
    const statuses = Object.fromEntries(
      TIMELINE_PRAYERS.map((id) => [id, drawnDone(id) ? 'completed' : log?.prayers[id]?.status])
    ) as Record<TimelinePrayer, string | undefined>;
    const row = buildTimeline(times, now, statuses).find((each) => each.current);
    if (!row) return null;
    // On the day her period starts or ends, only some of the five.
    const excused = excuse.prayers.includes(row.id);
    const rules = { status: row.status, times, now, excused, travelling: false };
    return {
      id: row.id,
      name: names[row.id],
      time: clock(row.time),
      status: row.status,
      over: timeOver(row.id, times, now),
      excused: excused && !discreet,
      canMark: canMarkFromHome(rules),
      canKaza: canKazaFromHome({ ...rules, prayer: row.id }),
      waiting: ops.some(
        (o) => o.kind === 'prayer' && o.body.date === salatDate && o.body.prayer === row.id
      ),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- names and clock follow lang, which `num` covers
  }, [times, now, log, excuse, discreet, ops, salatDate, lang]);

  /** Mark Done or Kaza from Home: the same plan and write as the Salat tab, on the prayer date. */
  const markFromHome = (id: TimelinePrayer, status: 'completed' | 'kaza') => {
    const plan = planStatus(
      {
        signedIn,
        date: salatDate,
        isToday: true,
        log,
        clock: dayClock(salatDate, now, place),
        now: new Date(),
      },
      id,
      status
    );
    if (plan.kind === 'guest') return toast.show(t('salatTracker.guestTap'));
    if (plan.kind === 'tooEarly') return toast.show(t('salatTracker.tooEarly'), 'warning');
    // In discreet mode the day looks as it does for everyone, so its light comes when it looks full.
    const othersDone =
      plan.allDone || (discreet && TIMELINE_PRAYERS.every((p) => p === id || isDone(p)));
    const m = momentOfMark(log, plan.vars, othersDone);
    const takeBack = m?.counts ? ownActions.note('salat') : undefined;
    void writes.markPrayer(plan.vars).catch((e: unknown) => {
      takeBack?.();
      stop();
      console.error('Salat mark not queued', e instanceof Error ? e.name : 'unknown');
      toast.show(t('salatWrites.dropped'), 'warning');
    });
    // The message brings the success pattern (doc 06 section 7) with it.
    const allDone = () => toast.show(t('app.allDone'), 'success');
    if (m) play(m, salatDate, id, allDone);
    if (m?.all) ownActions.goalShown('salat', getCacheOwner(), salatDate);
    // The fifth as a Kaza stays quiet: the words only.
    if (othersDone && !m?.all) allDone();
  };

  const locale = lang === 'bn' ? 'bn-BD' : 'en-US';
  // Today's date at the saved place (the phone's without one), as on the website's Home.
  const date = noonOf(calendarDay(now)).toLocaleDateString(locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const hijriToday = useHijriToday(now);
  const hijri = formatHijri(hijriToday.hijri, lang, hijriToday.named) ?? t('app.hijriFallback');
  const lbl = (name: string) => t('app.openCard', { name });
  const cardLabel = (name: string, met: boolean) =>
    met ? `${lbl(name)}, ${t('zikr.a11y.goalReached')}` : lbl(name);

  return (
    // The tab bar keeps the room at the bottom itself.
    <Screen scroll edges={EDGES}>
      <Block index={0}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text variant="title" display weight="bold">
              {date}
            </Text>
            <Text variant="small" tone="gold" weight="medium">
              {hijri}
            </Text>
            {day?.placeClockZone && placeLabel ? (
              <Text variant="caption" tone="gold" weight="medium">
                {t('home.placeClock', { place: placeOf(placeLabel, lang) })}
              </Text>
            ) : null}
          </View>
          {placeLabel ? (
            <Chip
              label={placeLabel}
              onPress={() => router.push('/place')}
              testID="home-place-chip"
            />
          ) : null}
        </View>
      </Block>

      <UpdateNotice />

      {mismatch ? (
        <ZoneMismatchCard
          place={mismatch.place}
          time={num(mismatch.time)}
          onKeep={mismatch.keep}
          onUpdate={() => router.push('/settings/place')}
        />
      ) : null}

      <CountryChoiceCard />
      <AutoOfferCard now={now} />
      <MonthQuestionCard now={now} />

      <Block index={1}>
        {day ? (
          <LiveHero
            day={day}
            fasting={fast.fasting}
            done={done}
            names={names}
            onToggle={openSalat}
            moment={moment}
          />
        ) : (
          <SetPlaceCard onPress={() => router.push('/place')} />
        )}
      </Block>

      {todayOnHome && day && current ? (
        <Block index={2}>
          <TodayTimeline
            item={current}
            onDone={(id) => markFromHome(id, 'completed')}
            onKaza={(id) => markFromHome(id, 'kaza')}
            onOpenSalat={openSalat}
            moment={moment}
          />
        </Block>
      ) : null}

      {verseOnHome ? (
        <Block index={2}>
          <VerseCard verse={verseOfDay(now)} lang={lang} />
        </Block>
      ) : null}

      <Block index={3}>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <QuickCard
              icon="clock"
              title={t('app.cardTimes')}
              label={lbl(t('app.cardTimes'))}
              onPress={() => router.push(day ? '/prayer-times' : '/place')}
            >
              {info ? (
                <>
                  <Text variant="small" tone="muted">
                    {info.next.name}
                  </Text>
                  <Text variant="h2" tabular>
                    {info.next.time}
                  </Text>
                </>
              ) : (
                <Text variant="small" tone="emerald" weight="semibold">
                  {t('home.setLocationShort')}
                </Text>
              )}
            </QuickCard>
          </View>
          <View className="flex-1">
            <QuickCard
              icon="check"
              title={t('app.cardTracker')}
              label={lbl(t('app.cardTracker'))}
              onPress={day ? openSalat : () => router.push('/place')}
              light={allDoneNow}
              lightKey={moment?.id}
              lightDelay={ALL_AT}
            >
              <TrackerValue
                done={doneRoll.shown}
                roll={doneRoll}
                total={TRACKED}
                label={`${t('app.prayersToday')}: ${doneCount}/${TRACKED}`}
                num={num}
              />
            </QuickCard>
          </View>
        </View>
      </Block>

      <Block index={4}>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <QuickCard
              icon="counter"
              title={t('home.quick.zikr')}
              label={cardLabel(t('home.quick.zikr'), zikrMet)}
              light={zikrLight.on}
              lightKey={zikrLight.id}
              goalMet={zikrMet}
              calling={zikr.todayTotal === 0 && zikr.streak === 0}
              onPress={() => router.push('/zikr')}
            >
              <CounterValue
                count={zikrRoll.shown}
                roll={zikrRoll}
                streak={zikr.streak}
                countLabel={t('app.todayWord')}
                streakLabel={t('app.dayStreak')}
                word={t('home.quick.zikr')}
                num={num}
              />
            </QuickCard>
          </View>
          <View className="flex-1">
            <QuickCard
              icon="book"
              title={t('home.quick.quran')}
              label={cardLabel(t('home.quick.quran'), quranMet)}
              light={quranLight.on}
              lightKey={quranLight.id}
              goalMet={quranMet}
              onPress={() => router.navigate('/quran')}
            >
              <CounterValue
                count={quranRoll.shown}
                roll={quranRoll}
                streak={quran?.streak ?? 0}
                countLabel={t('quranHabit.ayatToday')}
                streakLabel={t('app.dayStreak')}
                word={t('home.quick.quran')}
                num={num}
              />
            </QuickCard>
          </View>
        </View>
      </Block>

      <Block index={5}>
        <FastingHomeCard now={now} fast={cardFast} />
      </Block>
    </Screen>
  );
}

/** Dev only: `bustandeen://?theme=night&layout=b&t=780&lang=bn` sets the prototype
 *  state from a link, so a phone or an emulator can open any state directly. */
function useProtoLink() {
  const p = useLocalSearchParams<{
    theme?: string;
    layout?: string;
    frame?: string;
    t?: string;
    lang?: string;
  }>();
  useEffect(() => {
    if (!__DEV__) return;
    if (p.theme && (themeModes as readonly string[]).includes(p.theme)) {
      setThemeMode(p.theme as ThemeMode);
    }
    if (p.lang === 'en' || p.lang === 'bn') setLang(p.lang);
    setProto({
      ...(p.layout === 'a' || p.layout === 'b' ? { layout: p.layout } : null),
      ...(p.frame === 'arch' || p.frame === 'plain' ? { frame: p.frame } : null),
      ...(p.t ? { simMinutes: p.t === 'live' ? null : Number(p.t) } : null),
    });
  }, [p.theme, p.layout, p.frame, p.t, p.lang]);
}

const EDGES = ['top', 'left', 'right'] as const;

export function HomeScreen() {
  useProtoLink();
  return <HomeBody />;
}
