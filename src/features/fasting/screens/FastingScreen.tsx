import { fastDate, formatTime, type FastCautionId } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAuth } from '@/features/auth/store';
import { civil, hijriMonth } from '@/features/events/logic/text';
import { formatHijri } from '@/features/hijri/logic/format';
import { useMoonOpen } from '@/features/hijri/store';
import {
  useDiscreet,
  useFastExcused,
  useRayhanahExcuse,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { useOnce } from '@/features/moments/hooks';
import { shiftMonth } from '@/features/salat/logic/calendar';
import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { haptic } from '@/ui/haptics';
import { Icon } from '@/ui/Icon';
import { OfflineNote } from '@/ui/Layout';
import { CardLight } from '@/ui/Moments';
import { Rise } from '@/ui/motion';
import { useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { FastingMonth, FastingWeekStrip } from '../components/FastingDays';
import {
  CautionSheet,
  FastTypeSheet,
  sameType,
  type DebtOption,
  type FastType,
} from '../components/FastSheets';
import {
  ExcusedFast,
  GuestCard,
  haramTitle,
  openNote,
  HeroLink,
  KEPT_LIGHT_AT,
  KEPT_MS,
  Medallion,
  ProgressLine,
  SourceLine,
  SourcesNote,
  StatTile,
  WillSync,
} from '../components/parts';
import { QadaNotice } from '../components/QadaNotice';
import { HARAM_REFS, RAMADAN_REFS, VOLUNTARY_REFS } from '../content/refs';
import { cautionsToConfirm } from '../logic/dayRules';
import { needsFirstDay } from '../logic/kaffarahStart';
import {
  useFastClock,
  useFastDayRule,
  useFastTimes,
  useRamadanWindow,
} from '../hooks/useFastDayRule';
import { useCountIntention } from '../hooks/useCountIntention';
import { useFastingNotices } from '../hooks/useFastingNotices';
import { useFastingSummary } from '../hooks/useFastingReads';
import { useFastsToMakeUp } from '../hooks/useFastsToMakeUp';
import { useFastDay, useFastHistory, useFastingWrites } from '../hooks/useFastingWrites';
import {
  canComplete,
  debtsOf,
  logsByDate,
  OATH_DAYS,
  openDebts,
  qadaNoticeDays,
  type Debt,
} from '../logic/page';
import { fastingWrites } from '../store';
import type { FastingLog, FastingStatus } from '../types';

function Block({ index, children }: { index: number; children: ReactNode }) {
  return <Rise index={index}>{children}</Rise>;
}

/** The website's special-day page of a sunnah fast, where there is one. */
const SPECIAL_DAY = {
  mon_thu: 'fast_mon_thu',
  ayyam_bid: 'ayyam_al_bid',
  arafah: 'arafah',
  ashura: 'ashura',
  dhul_hijjah: 'dhul_hijjah_first10',
} as const;

const STATUS_MARK = {
  completed: { icon: 'check', tone: 'good' },
  intended: { icon: 'sun', tone: 'info' },
  broken: { icon: 'close', tone: 'danger' },
} as const;

/** How far back the wheel turns: as far as the history that is read. */
const WHEEL_DAYS = 364;

const typeOf = (d: Debt): FastType =>
  d.category === 'nadhr' ? { category: 'nadhr', vowId: d.vowId } : { category: d.category };

const loggedType = (l: FastingLog): FastType =>
  l.category === 'voluntary'
    ? { category: 'voluntary', kind: l.voluntaryKind ?? 'general' }
    : l.category === 'nadhr'
      ? { category: 'nadhr', vowId: l.vowId ?? '' }
      : { category: l.category };

/** The Fasting page (P7-07, web `pages/FastingTracker.tsx`), as approved in the P7-05 prototype. Every day here is a
 *  fast date. After Maghrib the page opens on the next fast; the one that ended is a tap away in the row. */
export function FastingScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const lang = useLang();
  const signedIn = useAuth().status === 'signed_in';
  const { now, selected, setSelected } = useFastClock();
  const today = fastDate(now);
  const tomorrow = addDays(today, 1);
  const wheelDays = useMemo(
    () => Array.from({ length: WHEEL_DAYS + 2 }, (_, i) => addDays(today, i - WHEEL_DAYS)),
    [today]
  );
  const kept = useOnce<string>(KEPT_MS);
  const [typeOpen, setTypeOpen] = useState(false);
  const [month, setMonth] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ day: string; type: FastType } | null>(null);
  const [ask, setAsk] = useState<{
    cautions: FastCautionId[];
    status: FastingStatus;
    /** A logged fast that is to become this kind. */
    to?: FastType;
  } | null>(null);

  const num = (n: number | string) => digits(n, lang);
  const { hijri, rule, named, open: unsettled } = useFastDayRule(selected);
  const { namedOf } = useMoonOpen(today);
  // A day that may have been Eid can be logged once it is over, as before: by then the person knows.
  const open = unsettled === 'maybeEid' && selected < today ? null : unsettled;
  // Empty on a day that is or may have been Eid, also once it is over and can be logged.
  const { recommended } = rule;
  const times = useFastTimes(selected);
  const { data: summary, isError } = useFastingSummary(now);
  const { ops } = useFastingWrites();
  // The year is read when the calendar opens, or the wheel nears the end of the summary's 60 days.
  const history = useFastHistory(365, month !== null || selected < addDays(today, -40), now);
  const day = useFastDay(selected);
  const byDate = signedIn ? logsByDate(summary?.recentLogs, history.data, ops, today) : {};
  const log: FastingLog | undefined = !signedIn
    ? undefined
    : day.data === undefined
      ? byDate[selected]
      : (day.data ?? undefined);
  const logs = { ...byDate, [selected]: log };
  // Once a read has failed (offline) the day can be logged: the retries are not waited for.
  const reading = signedIn && day.isLoading && day.failureCount === 0 && !log;

  // Her running days cover tomorrow too, as on the website; a past day of hers only when nothing was logged on it,
  // so a fast kept there can still be seen and removed.
  const excusedPast = useFastExcused(now);
  const discreet = useDiscreet();
  const her = useRayhanahExcuse(selected);
  const excused = signedIn && (her.fast || (!log && excusedPast(selected)));
  const future = selected > today;
  /** The fast has not begun: it can be intended, not said to be kept. */
  const beforeFajr = selected === today && !!times && now < times.fajr;
  const maghribPassed = selected === today && !!times && now >= times.maghrib;

  const fasts = useFastsToMakeUp(now);
  // Not known yet: no number, never a smaller one.
  const qadaLeft = signedIn && fasts.known ? fasts.left : 0;
  const soon = qadaNoticeDays(useRamadanWindow(today, qadaLeft > 0), qadaLeft);
  const debts = signedIn ? debtsOf(summary, fasts) : [];
  const kaffarah = signedIn && summary?.profile.kaffarah.active ? summary.kaffarah : null;
  const vows = debts.filter((d) => d.category === 'nadhr');

  /** Today's intention waits for the person, while another day is on screen. */
  const waitsForWord = useCountIntention(now) && selected !== today;

  useFastingNotices();

  const dayName = (d: string) =>
    d === today
      ? t('common.today')
      : d === addDays(today, -1)
        ? t('common.yesterday')
        : d === tomorrow
          ? t('common.tomorrow')
          : civil(d, lang, { weekday: 'short', day: 'numeric', month: 'short' });

  const left = (c: { done: number; target: number }) =>
    t('fasting.nLeft', { count: num(Math.max(0, c.target - c.done)) as never });
  const vowTitle = (id: string | undefined) =>
    summary?.profile.vows.find((v) => v.id === id)?.title ?? t('fasting.nadhr');
  const debtName = (d: Debt) => (d.category === 'nadhr' ? d.title : t(`fasting.${d.category}`));
  const debtOptions: DebtOption[] = [
    {
      id: 'qada',
      type: { category: 'qada' },
      label: t('fasting.qadaMakeupDay'),
      detail: [
        t('fasting.qadaMakeupDesc'),
        ...(qadaLeft > 0 ? [t('fasting.nLeft', { count: num(qadaLeft) as never })] : []),
      ].join(' · '),
    },
    // A kept vow is offered no more, but a logged fast can still be put right as one.
    ...(log ? debts : openDebts(debts))
      .filter((d) => d.category !== 'qada')
      .map((d) => ({
        id: d.id,
        type: typeOf(d),
        label:
          d.category === 'nadhr'
            ? t('fasting.vowLabel', { title: d.title })
            : t('fasting.kaffarahExpiationDay'),
        detail:
          d.category === 'nadhr'
            ? t('fasting.daysDone', { completed: num(d.done), target: num(d.target) })
            : t('fasting.consecutiveRun', { run: num(d.done), target: num(d.target) }),
      })),
  ];

  const suggested: FastType = { category: 'voluntary', kind: recommended[0] ?? 'general' };
  // What is chosen belongs to its day: another day starts from its own fast again (owner, 2026-12-30).
  const type = picked?.day === selected ? picked.type : suggested;
  const debt = debts.find((d) => sameType(typeOf(d), type));
  /** Under the kind's name: how much of a make-up is left, or when a sunnah fast is kept. */
  const typeDetail =
    type.category === 'voluntary'
      ? t(`fastingRules.voluntaryWhen.${type.kind}`)
      : !debt
        ? t('fasting.obligatoryMakeups')
        : debt.unknown
          ? '-'
          : `${num(debt.done)}/${num(debt.target)} · ${left(debt)}`;
  const typeName = (x: FastType) =>
    x.category === 'voluntary'
      ? t(`fastingRules.voluntary.${x.kind}`)
      : x.category === 'nadhr'
        ? vowTitle(x.vowId)
        : t(`fasting.${x.category}`);
  const logName = !log
    ? ''
    : log.category === 'voluntary'
      ? t(`fastingRules.voluntary.${log.voluntaryKind ?? 'general'}`)
      : log.category === 'nadhr'
        ? vowTitle(log.vowId)
        : t(`fasting.${log.category}`);
  const hijriLine = formatHijri(hijri, lang, unsettled ?? namedOf(selected));

  // The person has just said that this fast is kept.
  const light = kept.on === selected && log?.status === 'completed' ? kept.id : null;

  const notQueued = (e: unknown) => {
    console.error('Fast not queued', e instanceof Error ? e.name : 'unknown');
    toast.show(t('fasting.toast.saveFail'), 'warning');
  };
  /** A logged fast, put right: another kind, or what became of it. Its note stays. */
  const change = (status: FastingStatus, x: FastType) =>
    void fastingWrites()
      .logFast({
        date: selected,
        status,
        hijri: hijriLine ?? undefined,
        note: log?.note,
        category: x.category,
        voluntaryKind: x.category === 'voluntary' ? x.kind : undefined,
        vowId: x.category === 'nadhr' ? x.vowId : undefined,
      })
      .catch(notQueued);
  const save = (status: FastingStatus) => {
    setAsk(null);
    if (status === 'completed') haptic('success');
    // A logged fast keeps its own type; only what became of it changes.
    const what = log
      ? {
          category: log.category,
          voluntaryKind: log.voluntaryKind,
          vowId: log.vowId,
          note: log.note,
        }
      : {
          category: type.category,
          voluntaryKind: type.category === 'voluntary' ? type.kind : undefined,
          vowId: type.category === 'nadhr' ? type.vowId : undefined,
        };
    void fastingWrites()
      .logFast({ date: selected, status, hijri: hijriLine ?? undefined, ...what })
      .catch((e: unknown) => {
        kept.stop();
        notQueued(e);
      });
    if (status === 'completed') kept.play(selected);
    else kept.stop();
  };
  const cautionsFor = (category: FastType['category']) =>
    cautionsToConfirm(
      named,
      category,
      logs[addDays(selected, -1)]?.status,
      logs[addDays(selected, 1)]?.status
    );
  const request = (status: FastingStatus) => {
    if (!signedIn) return toast.show(t('fasting.guestTap'));
    if (rule.level !== 'normal' || open) return;
    const cautions = cautionsFor(type.category);
    if (cautions.length) return setAsk({ cautions, status });
    save(status);
  };
  const remove = () => {
    void fastingWrites()
      .clearFast(selected)
      .catch((e: unknown) => {
        console.error('Fast not removed', e instanceof Error ? e.name : 'unknown');
        toast.show(t('fasting.toast.clearFail'), 'warning');
      });
  };
  const pick = (d: string) => {
    setSelected(d);
    setMonth(null);
  };
  const choose = (x: FastType) => {
    if (!signedIn && x.category !== 'voluntary') return toast.show(t('fasting.guestTap'));
    setTypeOpen(false);
    if (log) {
      // A fast that was no sunnah fast becomes one: the note it was logged without comes now.
      const cautions =
        rule.level === 'normal' && !open && log.category !== 'voluntary' && log.status !== 'broken'
          ? cautionsFor(x.category)
          : [];
      if (cautions.length) return setAsk({ cautions, status: log.status, to: x });
      return change(log.status, x);
    }
    setPicked({ day: selected, type: x });
  };

  const waiting = ops.some((o) => o.kind !== 'tarawih' && o.body.date === selected);
  const clockText = (d: Date) => num(formatTime(d));
  const stats = signedIn ? summary?.stats : undefined;
  // Not read yet is not zero; a guest has none.
  const stat = (n: number | undefined) => (n === undefined ? (signedIn ? '-' : num(0)) : num(n));

  return (
    <Screen
      scroll
      note={
        signedIn && isError && !summary ? <OfflineNote message={t('salatWrites.offline')} /> : null
      }
    >
      <View className="flex-row items-center gap-2">
        <IconButton
          icon="chevron-start"
          label={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
        <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('home.quick.fasting')}
        </Text>
        <IconButton
          icon="calendar"
          label={t('fasting.openCalendarAriaLabel')}
          onPress={() => setMonth(month ? null : selected.slice(0, 7))}
          testID="fasting-calendar"
        />
        <IconButton
          icon="sliders"
          label={t('fasting.settingsTitle')}
          onPress={() => router.push('/fasting-settings')}
          testID="fasting-settings-open"
        />
      </View>

      {soon ? <QadaNotice days={soon} count={qadaLeft} /> : null}

      {month ? (
        <FastingMonth
          month={month}
          logs={logs}
          selected={selected}
          today={today}
          tomorrow={tomorrow}
          dayName={dayName}
          onMonth={(d) => setMonth(shiftMonth(month, d))}
          onPick={pick}
          lang={lang}
        />
      ) : null}

      <FastingWeekStrip
        days={wheelDays}
        logs={logs}
        selected={selected}
        today={today}
        dayName={dayName}
        onPick={pick}
        lang={lang}
      />

      {waitsForWord ? (
        <Card
          onPress={() => pick(today)}
          accessibilityLabel={`${t('app.fasting.todaysFast')}, ${t('fasting.intended')}`}
          testID="fast-today-waits"
          className="min-h-14 flex-row items-center gap-3 p-3"
        >
          <Icon name="sun" size={20} color="gold" />
          <View className="flex-1">
            <Text weight="semibold">{t('app.fasting.todaysFast')}</Text>
            <Text variant="small" tone="muted">
              {t('fasting.intended')}
            </Text>
          </View>
          <Icon name="chevron-end" size={18} mirrorInRtl />
        </Card>
      ) : null}
      {signedIn ? null : <GuestCard onSignIn={() => router.push('/sign-in')} />}

      {excused ? (
        // The day only, with nothing to log; in discreet mode without the word either.
        <ArchHero testID="fasting-plain">
          <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
            {dayName(selected)}
          </Text>
          <Text
            variant="small"
            tone="hero"
            fullWidth
            className="self-stretch text-center opacity-90"
          >
            {civil(selected, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
          </Text>
          {discreet ? null : (
            <View className="mt-3">
              <ExcusedFast />
            </View>
          )}
        </ArchHero>
      ) : (
        <Block index={0}>
          <View>
            <ArchHero testID="fasting-arch">
              <View className="gap-4">
                <View accessible accessibilityRole="header">
                  <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
                    {dayName(selected)}
                  </Text>
                  <Text
                    variant="small"
                    tone="hero"
                    fullWidth
                    className="self-stretch text-center opacity-90"
                  >
                    {civil(selected, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </Text>
                  {hijriLine ? (
                    <Text
                      variant="small"
                      tone="heroGold"
                      fullWidth
                      className="self-stretch text-center"
                    >
                      {hijriLine}
                    </Text>
                  ) : null}
                </View>

                {open ? (
                  <View className="gap-2" testID="fast-open-day">
                    <Medallion icon="moon" tone="gold" />
                    <Text
                      variant="lead"
                      weight="bold"
                      tone="hero"
                      fullWidth
                      className="self-stretch text-center"
                    >
                      {selected === today
                        ? openNote(t, open)
                        : open === 'thirtieth'
                          ? t('calendar.srcThirtieth', {
                              month: `${hijriMonth(9, lang)} ${num(hijri.year)}`,
                            })
                          : t('calendar.moonNote')}
                    </Text>
                    {selected === today && open === 'thirtieth' ? (
                      <Button
                        label={t('fasting.openRamadanTracker')}
                        icon="moon"
                        onPress={() => router.push('/ramadan')}
                        fill
                        testID="open-ramadan"
                      />
                    ) : null}
                    {log ? (
                      <HeroLink
                        label={t('fasting.removeLogAriaLabel')}
                        icon="trash"
                        onPress={remove}
                        testID="fast-remove"
                      />
                    ) : null}
                  </View>
                ) : rule.level === 'haram' && rule.haram ? (
                  <View className="gap-2" testID="fast-haram">
                    <Medallion icon="ban" tone="danger" />
                    <Text
                      variant="lead"
                      weight="bold"
                      tone="hero"
                      fullWidth
                      className="self-stretch text-center"
                    >
                      {selected === today
                        ? haramTitle(t, rule.haram, hijri.day, lang)
                        : t(`fastingRules.prohibited.${rule.haram}`)}
                    </Text>
                    <Text tone="hero" fullWidth className="self-stretch text-center">
                      {t(`fastingRules.prohibitedDetail.${rule.haram}`)}
                    </Text>
                    <SourceLine r={HARAM_REFS[rule.haram]} onHero />
                    {selected === today ? (
                      <Text
                        variant="small"
                        tone="hero"
                        fullWidth
                        className="self-stretch text-center opacity-90"
                      >
                        {t('fasting.enjoyBlessing')}
                      </Text>
                    ) : null}
                    {/* Logged before the moon was announced: it can still be taken off. */}
                    {log ? (
                      <HeroLink
                        label={t('fasting.removeLogAriaLabel')}
                        icon="trash"
                        onPress={remove}
                        testID="fast-remove"
                      />
                    ) : null}
                  </View>
                ) : rule.level === 'ramadan' ? (
                  <View className="gap-2" testID="fast-ramadan">
                    <Medallion icon="moon" tone="gold" />
                    <Text
                      variant="title"
                      weight="bold"
                      tone="heroGold"
                      fullWidth
                      className="self-stretch text-center"
                    >
                      {t('fasting.ramadanMubarak')}
                    </Text>
                    <Text tone="hero" fullWidth className="self-stretch text-center">
                      {t('fasting.ramadanHomeDesc')}
                    </Text>
                    <Button
                      label={t('fasting.openRamadanTracker')}
                      icon="moon"
                      onPress={() => router.push('/ramadan')}
                      fill
                      testID="open-ramadan"
                    />
                  </View>
                ) : reading ? (
                  <View testID="fast-reading">
                    <Skeleton height={48} radius={24} />
                  </View>
                ) : log ? (
                  <View className="gap-1" testID="fast-logged">
                    <Medallion
                      key={light ?? 'rest'}
                      {...STATUS_MARK[log.status]}
                      kept={light !== null}
                    />
                    <Text
                      variant="title"
                      weight="bold"
                      tone="hero"
                      fullWidth
                      className="mt-1 self-stretch text-center"
                    >
                      {t(`fasting.${log.status}`)}
                    </Text>
                    <Text
                      variant="small"
                      tone="heroGold"
                      weight="semibold"
                      fullWidth
                      className="self-stretch text-center"
                    >
                      {logName}
                    </Text>
                    {log.status === 'completed' ? (
                      <Text tone="hero" fullWidth className="self-stretch text-center">
                        {t('fasting.mayAllahAccept')}
                      </Text>
                    ) : null}
                    {canComplete(log, today, times?.maghrib ?? null, now) ? (
                      <Button
                        label={t('fasting.completedIt')}
                        icon="check"
                        onPress={() => save('completed')}
                        fill
                        testID="fast-complete"
                      />
                    ) : null}
                    {waiting ? <WillSync onHero testID="fast-waiting" /> : null}
                    <View className="mt-2 flex-row flex-wrap items-center justify-center gap-2">
                      {selected === today && !maghribPassed && log.status !== 'broken' ? (
                        <HeroLink label={t('fasting.brokeFast')} onPress={() => save('broken')} />
                      ) : null}
                      <HeroLink
                        label={t('app.fasting.edit')}
                        icon="pencil"
                        onPress={() => setTypeOpen(true)}
                        testID="fast-edit"
                      />
                    </View>
                  </View>
                ) : (
                  <View className="gap-3" testID="fast-open">
                    <PressableScale
                      haptic="select"
                      onPress={() => setTypeOpen(true)}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('fasting.whatKindOfFast')} ${typeName(type)}, ${typeDetail}`}
                      className="min-h-16 flex-row items-center gap-3 self-center rounded-card border-2 border-emerald bg-deep py-2.5 pe-4 ps-4"
                      testID="fast-type"
                    >
                      <Icon name="moon" size={22} color="emerald" />
                      <View className="shrink">
                        <Text weight="bold">{typeName(type)}</Text>
                        <Text variant="small" tone="muted">
                          {typeDetail}
                        </Text>
                      </View>
                      <Icon name="chevron-down" size={18} />
                    </PressableScale>
                    {future || beforeFajr ? (
                      <Button
                        label={t(future ? 'fasting.intendTomorrow' : 'fasting.fastingToday')}
                        icon="sun"
                        onPress={() => request('intended')}
                        fill
                        testID="fast-intend"
                      />
                    ) : (
                      <Button
                        label={t('fasting.iFasted', {
                          day: lang === 'en' ? lower(dayName(selected)) : dayName(selected),
                        })}
                        icon="check"
                        onPress={() => request('completed')}
                        fill
                        testID="fast-log"
                      />
                    )}
                    {selected === today && !beforeFajr ? (
                      <HeroLink
                        label={t('fasting.fastingToday')}
                        icon="sun"
                        onPress={() => request('intended')}
                        testID="fast-intend"
                      />
                    ) : null}
                  </View>
                )}

                {times && rule.level !== 'haram' && !open ? (
                  <View className="flex-row flex-wrap justify-center gap-x-6 gap-y-1 border-t border-hero-ink/15 pt-3">
                    <TimeText label={t('app.suhoorEnds')} time={clockText(times.sehri)} />
                    <TimeText label={t('fasting.iftar')} time={clockText(times.maghrib)} />
                  </View>
                ) : null}
              </View>
            </ArchHero>
            {light === null ? null : (
              <CardLight key={light} shape="arch" delay={KEPT_LIGHT_AT} color="hero-gold" />
            )}
          </View>
        </Block>
      )}

      {rule.level === 'normal' && !excused && !open
        ? recommended.map((r, i) => {
            const special = r in SPECIAL_DAY ? SPECIAL_DAY[r as keyof typeof SPECIAL_DAY] : null;
            return (
              <Block key={r} index={i + 1}>
                <Card className="gap-1.5 p-4" testID={`recommended-${r}`}>
                  <View className="flex-row flex-wrap items-center gap-2">
                    <Text weight="bold">{t(`fastingRules.voluntary.${r}`)}</Text>
                    <View className="rounded-full bg-emerald/10 px-2 py-0.5">
                      <Text variant="caption" tone="emerald" weight="bold" tight>
                        {t('fasting.sunnahFast')}
                      </Text>
                    </View>
                  </View>
                  <Text variant="small">{t(`fastingRules.voluntaryVirtue.${r}`)}</Text>
                  <View className="flex-row flex-wrap items-center gap-x-5">
                    {special ? (
                      <PressableScale
                        onPress={() =>
                          router.push({ pathname: '/special-day/[id]', params: { id: special } })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${t('fasting.learnMore')}, ${t(`fastingRules.voluntary.${r}`)}`}
                        className="min-h-tap flex-row items-center gap-1"
                      >
                        <Text variant="caption" tone="emerald" weight="bold" tight>
                          {t('fasting.learnMore')}
                        </Text>
                        <Icon name="chevron-end" size={12} color="emerald" mirrorInRtl />
                      </PressableScale>
                    ) : null}
                  </View>
                </Card>
              </Block>
            );
          })
        : null}

      {rule.level === 'normal' && rule.cautions.length && !log && !excused && !open ? (
        <View className="flex-row items-start gap-2 px-1" accessible testID="fast-caution-line">
          <Icon name="warning" size={18} color="gold" />
          <Text variant="small" tone="gold" className="flex-1">
            {`${rule.cautions.map((c) => t(`fastingRules.disliked.${c}`)).join(' · ')}. ${t('fasting.remindBeforeLogging')}`}
          </Text>
        </View>
      ) : null}

      <View className="flex-row gap-2">
        <StatTile value={stat(stats?.thisMonth)} label={t('fasting.thisMonth')} tone="emerald" />
        {signedIn && fasts.owed > 0 ? (
          <StatTile
            value={fasts.known ? num(qadaLeft) : '-'}
            label={t('fasting.qadaLeft')}
            tone="gold"
          />
        ) : (
          <StatTile value={stat(stats?.last30)} label={t('fasting.last30d')} tone="info" />
        )}
        {kaffarah ? (
          <StatTile value={num(kaffarah.currentRun)} label={t('fasting.kaffarahRun')} tone="warm" />
        ) : (
          <StatTile value={stat(stats?.total)} label={t('fasting.allTime')} tone="info" />
        )}
      </View>

      {vows.length ? (
        <Card className="gap-4 p-4" testID="fast-vows">
          {vows.map((v) => {
            const count = `${num(v.done)}/${num(v.target)}`;
            return (
              <View key={v.id} className="gap-2">
                <View
                  className="flex-row justify-between gap-3"
                  accessible
                  accessibilityLabel={`${t('fasting.vowLabel', { title: debtName(v) })}, ${count}`}
                >
                  <Text variant="small" weight="semibold" className="flex-1">
                    {debtName(v)}
                  </Text>
                  <Text variant="small" tone="muted" tabular>
                    {count}
                  </Text>
                </View>
                <ProgressLine value={v.done} max={v.target} />
              </View>
            );
          })}
        </Card>
      ) : null}

      {summary && kaffarah && needsFirstDay(summary) ? (
        // In place of "broken": without a first day a finished kaffarah looks the same as one with a gap.
        <PressableScale
          onPress={() => router.push('/fasting-settings')}
          accessibilityRole="button"
          accessibilityLabel={t('app.kaffarah.noFirstDay')}
          className="min-h-tap flex-row items-center gap-2 px-1"
          testID="kaffarah-no-first-line"
        >
          <Icon name="info" size={18} color="gold" />
          <Text variant="small" tone="gold" className="flex-1">
            {t('app.kaffarah.noFirstDay')}
          </Text>
          <Icon name="chevron-end" size={16} color="gold" mirrorInRtl />
        </PressableScale>
      ) : kaffarah?.runStale && kaffarah.completed > 0 ? (
        <View className="flex-row items-start gap-2 px-1" accessible testID="kaffarah-broken">
          <Icon name="warning" size={18} color="gold" />
          <Text variant="small" tone="gold" className="flex-1">
            {summary?.profile.kaffarah.targetDays === OATH_DAYS
              ? t('app.kaffarah.gap')
              : t('fasting.kaffarahChainBroken', {
                  days: num(summary?.profile.kaffarah.targetDays ?? 60),
                })}
          </Text>
        </View>
      ) : null}

      <SourcesNote
        refs={
          open
            ? []
            : rule.level === 'ramadan'
              ? [RAMADAN_REFS.prescribed]
              : rule.level === 'normal'
                ? recommended.map((r) => VOLUNTARY_REFS[r])
                : rule.haram
                  ? [HARAM_REFS[rule.haram]]
                  : []
        }
      />

      <FastTypeSheet
        visible={typeOpen}
        onClose={() => setTypeOpen(false)}
        recommended={recommended}
        type={log ? loggedType(log) : type}
        debts={debtOptions}
        onPick={choose}
        logged={
          log
            ? {
                status: log.status,
                // Before its day a fast is only intended.
                onStatus: future
                  ? undefined
                  : (status) => {
                      setTypeOpen(false);
                      change(status, loggedType(log));
                    },
                onRemove: () => {
                  setTypeOpen(false);
                  remove();
                },
              }
            : undefined
        }
      />
      <CautionSheet
        cautions={ask?.cautions ?? []}
        onClose={() => setAsk(null)}
        onLog={() => {
          if (!ask) return;
          if (!ask.to) return save(ask.status);
          setAsk(null);
          change(ask.status, ask.to);
        }}
      />
    </Screen>
  );
}

/** "I fasted today", but "I fasted Mon, 14 Dec" keeps its capitals. */
const lower = (s: string) => (/\d/.test(s) ? s : s.toLowerCase());

function TimeText({ label, time }: { label: string; time: string }) {
  return (
    <View className="flex-row items-center gap-1.5" accessible>
      <Text variant="small" tone="hero" className="opacity-90">
        {label}
      </Text>
      <Text variant="small" tone="heroGold" weight="bold" tabular>
        {time}
      </Text>
    </View>
  );
}
