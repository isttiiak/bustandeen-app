import { formatTime } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { civil } from '@/features/events/logic/text';
import { formatHijri } from '@/features/hijri/logic/format';
import { useLang } from '@/features/settings/langStore';
import { addDays } from '@/lib/days';
import { digits } from '@/lib/format';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { useToast } from '@/ui/Overlays';
import { PressableScale } from '@/ui/PressableScale';
import { Text, type TextTone } from '@/ui/Text';

import { useFastTimes, useNextSunnahFast, useRamadanWindow } from '../hooks/useFastDayRule';
import { useFastingNotices } from '../hooks/useFastingNotices';
import { useFastingSummary } from '../hooks/useFastingReads';
import { useFastingWrites } from '../hooks/useFastingWrites';
import { useFastsToMakeUp } from '../hooks/useFastsToMakeUp';
import { useRamadanSoFar } from '../hooks/useRamadanSoFar';
import type { TodayFast } from '../hooks/useTodayFast';
import { cautionsToConfirm } from '../logic/dayRules';
import { fastProgress, RAMADAN_NAMED_FROM, ramadanDaysLeft } from '../logic/homeCard';
import { qadaNoticeDays } from '../logic/page';
import { quickFastPlan } from '../logic/quick';
import { drawFast } from '../drawnFast';
import { fastingWrites } from '../store';
import type { FastingLog } from '../types';
import { FastArch } from './FastArch';
import { haramTitle, openNote, WillSync } from './parts';
import { QadaNotice } from './QadaNotice';

/** Today's fast, when today is the day before `day`. */
const dayBefore = (day: string, today: string, log: FastingLog | undefined) =>
  addDays(today, 1) === day ? log?.status : undefined;

/** One of the three facts at the foot of the card. */
function Fact(props: {
  value: string;
  label: string;
  tone: TextTone;
  /** What a screen reader says, when it is more than the two. */
  spoken?: string;
  testID?: string;
}) {
  return (
    <View
      className="min-w-[88px] flex-1 items-center"
      accessible
      accessibilityLabel={props.spoken ?? `${props.label}: ${props.value}`}
      testID={props.testID}
    >
      <Text variant="title" display weight="bold" tone={props.tone} tight>
        {props.value}
      </Text>
      <Text variant="caption" tone="muted" className="text-center">
        {props.label}
      </Text>
    </View>
  );
}

/** Home's fasting card (D62, picture approved 2026-12-29; web `FastingQuickCard`): fasting's place in the app, so it is
 *  always there. In Ramadan it is the Ramadan card. The make-up notice stands above it in the last 30 days before
 *  Ramadan (approved for Home in the app; the website shows it on the Fasting page). */
export function FastingHomeCard({ now, fast }: { now: Date; fast: TodayFast }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const lang = useLang();
  const num = (n: number | string) => digits(n, lang);
  const { signedIn, today, hijri, rule, open, log, excused, discreet, reading } = fast;

  const { data } = useFastingSummary(now);
  const summary = signedIn ? data : undefined;
  const month = useRamadanWindow(today, true);
  const fasts = useFastsToMakeUp(now);
  // Discreet mode: no number here, since whoever knows how many fasts she missed could compare. The Fasting page has it.
  const qadaLeft = signedIn && fasts.known && !discreet ? fasts.left : 0;
  const soon = qadaNoticeDays(month, qadaLeft);
  const next = useNextSunnahFast(today);
  const nextTimes = useFastTimes(next?.day ?? today);
  const todayTimes = useFastTimes(today);
  const tomorrowTimes = useFastTimes(addDays(today, 1));
  // The Fasting page's own rule: the day needs the note unless it is joined to today's fast or has its own virtue.
  const fridayAlone =
    !!next &&
    cautionsToConfirm(next.rule, 'voluntary', dayBefore(next.day, today, log), undefined).includes(
      'friday_alone'
    );
  useFastingNotices();
  const { ops } = useFastingWrites();
  const waiting = signedIn && ops.some((o) => o.kind !== 'tarawih' && o.body.date === today);

  const ask = t(fast.tomorrow ? 'app.fasting.tomorrowAsk' : 'home.quick.fastingToday');
  const plan = quickFastPlan(rule);
  const ramadan = !open && plan.kind === 'ramadan' && (!excused || discreet);
  const soFar = useRamadanSoFar(ramadan ? month : null, now, log);
  const on = log?.status === 'intended' || log?.status === 'completed';
  const broken = log?.status === 'broken';
  // A logged fast says what it is; on a disliked day with nothing logged there is no kind to suggest.
  const kind = log
    ? log.category === 'voluntary'
      ? t(`fastingRules.voluntary.${log.voluntaryKind ?? 'general'}`)
      : t(`fasting.${log.category}`)
    : plan.kind === 'log'
      ? t(`fastingRules.voluntary.${plan.voluntaryKind}`)
      : null;

  const failed = (message: 'saveFail' | 'clearFail') => (e: unknown) => {
    console.error('Fast not queued', e instanceof Error ? e.name : 'unknown');
    toast.show(t(`fasting.toast.${message}`), 'warning');
  };
  const save = (what: Omit<FastingLog, 'date' | '_id' | 'tarawih'>) =>
    void fastingWrites()
      .logFast({ hijri: formatHijri(hijri, lang) ?? undefined, ...what, date: today })
      .catch(failed('saveFail'));
  /** A second tap takes it back, as on the website. */
  const yes = () => {
    if (!signedIn) return toast.show(t('fasting.guestTap'));
    // Her day in discreet mode: the card looks as on every day after a tap, but it is only drawn. Nothing is saved.
    if (excused) {
      const voluntaryKind = plan.kind === 'log' ? plan.voluntaryKind : 'general';
      return drawFast(
        today,
        log ? undefined : { date: today, category: 'voluntary', voluntaryKind, status: 'intended' }
      );
    }
    if (log) return void fastingWrites().clearFast(today).catch(failed('clearFail'));
    if (plan.kind !== 'log') return router.push('/fasting');
    save({ category: 'voluntary', voluntaryKind: plan.voluntaryKind, status: 'intended' });
  };
  const broke = () => {
    if (!log) return;
    if (excused) return drawFast(today, { ...log, status: 'broken' });
    const { category, voluntaryKind, vowId, note } = log;
    save({ category, voluntaryKind, vowId, note, status: 'broken' });
  };

  const clock = (d: Date) => num(formatTime(d));
  const openPage = () => router.push(ramadan ? '/ramadan' : '/fasting');
  // Said to be hers only outside discreet mode; then the card says nothing else.
  const resting = excused && !discreet;
  // In discreet mode her day looks as every day does, question and button too, or what is missing would be a hint.
  const asks = !resting && !open && (plan.kind === 'log' || plan.kind === 'caution');
  const following = ramadan || (asks && on && !fast.tomorrow);
  const progress = following && todayTimes ? fastProgress(now, todayTimes) : null;
  const over = following && !!todayTimes && now >= todayTimes.maghrib;
  // After Maghrib in Ramadan the next suhoor counts, as on the Ramadan page: dawn moves each day. Never after the last fast.
  const nextFast =
    ramadan && over ? month?.days.find((d) => d.date === addDays(today, 1)) : undefined;
  const times = nextFast && tomorrowTimes ? tomorrowTimes : todayTimes;
  const left = progress
    ? progress.hours
      ? t('app.fasting.leftHours', { h: num(progress.hours), m: num(progress.minutes) })
      : t('app.fasting.leftMinutes', { m: num(progress.minutes) })
    : null;
  const day = month?.todayNumber ?? 0;
  const pill = !month
    ? null
    : open === 'thirtieth'
      ? t('ramadan.possibleDay', { day: num(30) })
      : month.active
        ? t('ramadan.dayLabel', { day: num(day) })
        : month.daysUntil > 0 && month.daysUntil <= RAMADAN_NAMED_FROM
          ? t('home.ramadanIn', { days: num(month.daysUntil) })
          : null;
  const [fewest, most] = ramadanDaysLeft(day, month?.days.length ?? 30, !!month?.possible30);
  const amount = (n: number | null | undefined) => (n === null || n === undefined ? '-' : num(n));
  const title = t(ramadan ? 'ramadan.title' : 'home.quick.fasting');
  const yesWord = t(
    broken
      ? 'home.quick.broken'
      : fast.tomorrow
        ? 'app.fasting.yesTomorrow'
        : on
          ? 'app.fasting.on'
          : 'app.fasting.yesToday'
  );

  return (
    <View className="gap-4">
      {soon ? (
        <QadaNotice days={soon} count={qadaLeft} onPress={() => router.push('/fasting')} />
      ) : null}
      <Card className="gap-3 p-4" testID="home-fasting">
        <View className="flex-row flex-wrap items-center gap-2">
          <PressableScale
            onPress={openPage}
            accessibilityRole="button"
            accessibilityLabel={[
              t('app.openCard', { name: title }),
              resting ? t('home.excused') : null,
            ]
              .filter(Boolean)
              .join(', ')}
            containerClassName="min-w-[140px] flex-1"
            className="min-h-tap flex-row items-center gap-2"
            testID="home-fasting-open"
          >
            <Icon name="moon" size={20} color="gold" />
            <View className="flex-1">
              <Text variant="lead" display weight="bold">
                {title}
              </Text>
              {resting ? (
                <Text variant="caption" tone="muted">
                  {t('home.excused')}
                </Text>
              ) : null}
            </View>
            {pill && !resting ? null : (
              <Icon name="chevron-end" size={16} color="gold-dim" mirrorInRtl />
            )}
          </PressableScale>
          {pill && !resting ? (
            <PressableScale
              onPress={() => router.push('/ramadan')}
              accessibilityRole="button"
              accessibilityLabel={ramadan ? t('home.ramadanDay', { day: num(day) }) : pill}
              className="min-h-tap justify-center rounded-control border border-gold bg-gold/10 px-3"
              testID="home-ramadan"
            >
              <Text variant="caption" tone="gold" weight="bold" tight>
                {pill}
              </Text>
            </PressableScale>
          ) : null}
        </View>

        {resting ? null : open ? (
          <View className="gap-2" testID="home-fasting-open-day">
            <Text variant="small" weight="semibold">
              {openNote(t, open)}
            </Text>
            {open === 'thirtieth' ? (
              <>
                {todayTimes ? (
                  <Text variant="small" tone="muted">
                    {`${t('ramadan.sheetPossible30')}: ${t('app.suhoorIftar', {
                      fajr: clock(todayTimes.sehri),
                      maghrib: clock(todayTimes.maghrib),
                    })}`}
                  </Text>
                ) : null}
                <Button
                  label={t('home.quick.openRamadan')}
                  variant="secondary"
                  onPress={() => router.push('/ramadan')}
                  fill
                  testID="home-open-ramadan"
                />
              </>
            ) : null}
          </View>
        ) : plan.kind === 'haram' ? (
          <Text variant="small" tone="danger" weight="semibold" testID="home-fasting-haram">
            {haramTitle(t, plan.id, hijri.day, lang)}
          </Text>
        ) : null}

        {ramadan || asks ? (
          <FastArch at={over ? 1 : (progress?.at ?? null)}>
            {progress ? (
              <View
                accessible
                accessibilityLabel={`${left} ${t(progress.next === 'iftar' ? 'app.fasting.untilIftar' : 'app.fasting.untilSuhoor')}`}
                className="items-center"
                testID="home-fasting-left"
              >
                <Text variant="h2" tabular tight className="text-center">
                  {left}
                </Text>
                <Text variant="small" tone="muted" className="text-center">
                  {[
                    t(
                      progress.next === 'iftar'
                        ? 'app.fasting.untilIftar'
                        : 'app.fasting.untilSuhoor'
                    ),
                    ramadan ? null : kind,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            ) : ramadan ? (
              <Text variant="h2" tight className="text-center">
                {t('ramadan.dayLabel', { day: num(day) })}
              </Text>
            ) : (
              <PressableScale
                onPress={() => router.push('/fasting')}
                accessibilityRole="button"
                accessibilityLabel={[ask, kind, t('home.quick.change')].filter(Boolean).join(', ')}
                className="min-h-tap items-center justify-center"
                testID="home-fasting-change"
              >
                <Text variant="h2" tight className="text-center">
                  {ask}
                </Text>
                {kind ? (
                  <Text variant="small" tone="muted" className="text-center">
                    {`${kind} · `}
                    <Text variant="small" tone="gold" className="underline">
                      {t('home.quick.change')}
                    </Text>
                  </Text>
                ) : null}
              </PressableScale>
            )}
          </FastArch>
        ) : null}

        {times && !resting && !open && plan.kind !== 'haram' ? (
          <View className="gap-1" testID="home-fasting-times">
            {times !== todayTimes ? (
              <Text variant="caption" tone="gold" weight="bold" className="text-center">
                {[
                  t('common.tomorrow'),
                  month?.possible30 && nextFast?.dayNumber === 30
                    ? t('ramadan.sheetPossible30')
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            ) : null}
            <View className="flex-row flex-wrap justify-between gap-2">
              <DayTime label={t('app.suhoorEnds')} time={clock(times.sehri)} />
              <DayTime label={t('fasting.iftar')} time={clock(times.maghrib)} end />
            </View>
          </View>
        ) : null}

        {ramadan ? (
          <Button
            label={t('home.quick.openRamadan')}
            onPress={() => router.push('/ramadan')}
            fill
            testID="home-open-ramadan"
          />
        ) : asks ? (
          <View className="flex-row flex-wrap gap-2.5">
            <PressableScale
              haptic="select"
              onPress={yes}
              disabled={reading}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: reading }}
              accessibilityLabel={`${yesWord}. ${ask}`}
              containerClassName="min-w-[150px] flex-[2]"
              className={`min-h-tap flex-row items-center justify-center gap-2 rounded-control border px-4 ${
                on
                  ? 'border-emerald bg-emerald/15'
                  : broken
                    ? 'border-edge bg-deep'
                    : 'border-emerald bg-emerald-dim'
              }`}
              testID="home-fasting-yes"
            >
              {on ? <Icon name="check" size={18} color="emerald" /> : null}
              <Text weight="bold" tone={on ? 'emerald' : broken ? 'ink' : 'onColor'} tight>
                {yesWord}
              </Text>
            </PressableScale>
            {log?.status === 'intended' && !fast.tomorrow ? (
              <PressableScale
                haptic="select"
                onPress={broke}
                accessibilityRole="button"
                accessibilityLabel={t('home.quick.broke')}
                containerClassName="min-w-[96px] flex-1"
                className="min-h-tap items-center justify-center rounded-control border border-warm px-3"
                testID="home-fasting-broke"
              >
                <Text weight="bold" tone="warm" tight>
                  {t('home.quick.broke')}
                </Text>
              </PressableScale>
            ) : null}
          </View>
        ) : null}
        {waiting && !excused ? <WillSync /> : null}

        {resting ? null : (
          <View className="flex-row flex-wrap gap-2 border-t border-border pt-3">
            {ramadan ? (
              <>
                <Fact
                  value={amount(soFar.fasted)}
                  label={t('app.fasting.fasted')}
                  tone="emerald"
                  testID="home-ramadan-fasted"
                />
                <Fact
                  value={amount(soFar.tarawih)}
                  label={t('ramadanSalat.tarawih')}
                  tone="gold"
                  testID="home-ramadan-tarawih"
                />
                <Fact
                  value={fewest === most ? num(most) : num(`${fewest}-${most}`)}
                  label={t('app.fasting.daysLeft')}
                  tone="info"
                  testID="home-ramadan-left"
                />
              </>
            ) : (
              <>
                <Fact
                  value={amount(signedIn ? summary?.stats.thisMonth : 0)}
                  label={t('fasting.thisMonth')}
                  tone="emerald"
                  testID="home-fasting-month"
                />
                {discreet ? null : (
                  <Fact
                    value={amount(!signedIn ? 0 : fasts.known ? fasts.left : null)}
                    label={t('fasting.qadaLeft')}
                    tone="gold"
                    testID="home-fasting-qada"
                  />
                )}
                {next ? (
                  <Fact
                    value={civil(next.day, lang, { weekday: 'short' })}
                    label={t('app.fasting.nextSunnah')}
                    tone="info"
                    spoken={[
                      next.kind === 'mon_thu'
                        ? t('home.quick.nextSunnahDay', {
                            day: civil(next.day, lang, { weekday: 'long' }),
                          })
                        : t('home.quick.nextSunnah', {
                            day: civil(next.day, lang, { weekday: 'long' }),
                            kind: t(`fastingRules.voluntary.${next.kind}`),
                          }),
                      ...(nextTimes
                        ? [
                            t('app.suhoorIftar', {
                              fajr: clock(nextTimes.sehri),
                              maghrib: clock(nextTimes.maghrib),
                            }),
                          ]
                        : []),
                    ].join(' · ')}
                    testID="home-next-fast"
                  />
                ) : null}
              </>
            )}
          </View>
        )}
        {fridayAlone && !resting && !ramadan ? (
          <Text variant="caption" tone="muted" testID="home-friday-note">
            {t('fastingRules.dislikedDetail.friday_alone')}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}

function DayTime({ label, time, end = false }: { label: string; time: string; end?: boolean }) {
  return (
    <View className={end ? 'items-end' : ''} accessible accessibilityLabel={`${label} ${time}`}>
      <Text variant="caption" tone="muted">
        {label}
      </Text>
      <Text weight="bold" tabular>
        {time}
      </Text>
    </View>
  );
}
