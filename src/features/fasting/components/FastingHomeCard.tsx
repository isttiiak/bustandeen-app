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
import { Text } from '@/ui/Text';

import { useFastTimes, useNextSunnahFast, useRamadanWindow } from '../hooks/useFastDayRule';
import { useFastingNotices } from '../hooks/useFastingNotices';
import { useFastingSummary } from '../hooks/useFastingReads';
import { useFastingWrites } from '../hooks/useFastingWrites';
import { useFastsToMakeUp } from '../hooks/useFastsToMakeUp';
import type { TodayFast } from '../hooks/useTodayFast';
import { cautionsToConfirm } from '../logic/dayRules';
import { qadaNoticeDays } from '../logic/page';
import { quickFastPlan } from '../logic/quick';
import { fastingWrites } from '../store';
import type { FastingLog } from '../types';
import { haramTitle, openNote, WillSync } from './parts';
import { QadaNotice } from './QadaNotice';

/** Today's fast, when today is the day before `day`. */
const dayBefore = (day: string, today: string, log: FastingLog | undefined) =>
  addDays(today, 1) === day ? log?.status : undefined;

/** Home's fasting card (web `FastingQuickCard` with the Ramadan pill of `HomeGoals`), and the make-up notice above it
 *  in the last 30 days before Ramadan (approved for Home in the app; the website shows it on the Fasting page). */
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
  const qadaLeft = signedIn && fasts.known ? fasts.left : 0;
  const soon = qadaNoticeDays(month, qadaLeft);
  const next = useNextSunnahFast(today);
  const nextTimes = useFastTimes(next?.day ?? today);
  const todayTimes = useFastTimes(today);
  // The Fasting page's own rule: the day needs the note unless it is joined to today's fast or has its own virtue.
  const fridayAlone =
    !!next &&
    cautionsToConfirm(next.rule, 'voluntary', dayBefore(next.day, today, log), undefined).includes(
      'friday_alone'
    );
  useFastingNotices();
  const { ops } = useFastingWrites();
  const waiting = signedIn && ops.some((o) => o.kind !== 'tarawih' && o.body.date === today);

  const plan = quickFastPlan(rule);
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
    if (log) return void fastingWrites().clearFast(today).catch(failed('clearFail'));
    if (plan.kind !== 'log') return router.push('/fasting');
    save({ category: 'voluntary', voluntaryKind: plan.voluntaryKind, status: 'intended' });
  };
  const broke = () => {
    if (!log) return;
    const { category, voluntaryKind, vowId, note } = log;
    save({ category, voluntaryKind, vowId, note, status: 'broken' });
  };

  const sub =
    excused && !discreet
      ? t('home.excused')
      : !signedIn || summary
        ? t('home.quick.fastsThisMonth', { n: num(summary?.stats.thisMonth ?? 0) })
        : null;

  return (
    <View className="gap-4">
      {soon ? (
        <QadaNotice days={soon} count={qadaLeft} onPress={() => router.push('/fasting')} />
      ) : null}
      <Card className="gap-3 p-4" testID="home-fasting">
        <View className="flex-row flex-wrap items-center gap-2">
          <PressableScale
            onPress={() => router.push('/fasting')}
            accessibilityRole="button"
            accessibilityLabel={[t('app.openCard', { name: t('home.quick.fasting') }), sub]
              .filter(Boolean)
              .join(', ')}
            containerClassName="min-w-[140px] flex-1"
            className="min-h-tap flex-row items-center gap-2"
            testID="home-fasting-open"
          >
            <Icon name="moon" size={18} color="gold" />
            <View className="shrink">
              <Text variant="small" tone="muted" weight="semibold">
                {t('home.quick.fasting')}
              </Text>
              {sub ? (
                <Text variant="caption" tone="muted">
                  {sub}
                </Text>
              ) : null}
            </View>
            <Icon name="chevron-end" size={14} color="gold-dim" mirrorInRtl />
          </PressableScale>
          {month && (!excused || discreet) ? (
            <PressableScale
              onPress={() => router.push('/ramadan')}
              accessibilityRole="button"
              className="min-h-tap justify-center rounded-control border border-gold/40 bg-gold/10 px-3"
              testID="home-ramadan"
            >
              <Text variant="caption" tone="gold" weight="bold" tight>
                {open === 'thirtieth'
                  ? t('ramadan.possibleDay', { day: num(30) })
                  : month.active
                    ? t('home.ramadanDay', { day: num(month.todayNumber ?? 0) })
                    : t('home.ramadanIn', { days: num(month.daysUntil) })}
              </Text>
            </PressableScale>
          ) : null}
        </View>
        {excused ? null : open ? (
          <View className="gap-2" testID="home-fasting-open-day">
            <Text variant="small" weight="semibold">
              {openNote(t, open)}
            </Text>
            {open === 'thirtieth' ? (
              <>
                {todayTimes ? (
                  <Text variant="small" tone="muted">
                    {`${t('ramadan.sheetPossible30')}: ${t('home.quick.suhoorIftar', {
                      fajr: num(formatTime(todayTimes.sehri)),
                      maghrib: num(formatTime(todayTimes.maghrib)),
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
        ) : plan.kind === 'ramadan' ? (
          <Button
            label={t('home.quick.openRamadan')}
            variant="secondary"
            onPress={() => router.push('/ramadan')}
            fill
            testID="home-open-ramadan"
          />
        ) : (
          <View className="flex-row flex-wrap items-center gap-2">
            <PressableScale
              onPress={() => router.push('/fasting')}
              accessibilityRole="button"
              accessibilityLabel={[t('home.quick.fastingToday'), kind, t('home.quick.change')]
                .filter(Boolean)
                .join(', ')}
              containerClassName="min-w-[140px] flex-1"
              className="min-h-tap justify-center"
            >
              <Text weight="semibold">{t('home.quick.fastingToday')}</Text>
              {kind ? (
                <Text variant="caption" tone="muted">
                  {`${kind} · `}
                  <Text variant="caption" tone="gold" className="underline">
                    {t('home.quick.change')}
                  </Text>
                </Text>
              ) : null}
            </PressableScale>
            <PressableScale
              haptic="select"
              onPress={yes}
              disabled={reading}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: reading }}
              accessibilityLabel={`${t('home.quick.fastingToday')} ${t(broken ? 'home.quick.broken' : 'home.quick.yes')}`}
              className={`min-h-tap min-w-tap items-center justify-center rounded-control border px-4 ${on ? 'border-emerald-dim bg-emerald-dim' : 'border-border bg-surface/50'}`}
              testID="home-fasting-yes"
            >
              <Text variant="small" weight="bold" tone={on ? 'onColor' : 'ink'} tight>
                {t(broken ? 'home.quick.broken' : 'home.quick.yes')}
              </Text>
            </PressableScale>
            {log?.status === 'intended' ? (
              <PressableScale
                haptic="select"
                onPress={broke}
                accessibilityRole="button"
                accessibilityLabel={t('home.quick.broke')}
                className="min-h-tap min-w-tap items-center justify-center rounded-control border border-warm/50 px-4"
                testID="home-fasting-broke"
              >
                <Text variant="small" weight="bold" tone="warm" tight>
                  {t('home.quick.broke')}
                </Text>
              </PressableScale>
            ) : null}
          </View>
        )}
        {waiting && !excused ? <WillSync /> : null}
        {next && (!excused || discreet) ? (
          <Text variant="caption" tone="muted" testID="home-next-fast">
            {[
              next.kind === 'mon_thu'
                ? t('home.quick.nextSunnahDay', { day: civil(next.day, lang, { weekday: 'long' }) })
                : t('home.quick.nextSunnah', {
                    day: civil(next.day, lang, { weekday: 'long' }),
                    kind: t(`fastingRules.voluntary.${next.kind}`),
                  }),
              ...(nextTimes
                ? [
                    t('home.quick.suhoorIftar', {
                      fajr: num(formatTime(nextTimes.sehri)),
                      maghrib: num(formatTime(nextTimes.maghrib)),
                    }),
                  ]
                : []),
            ].join(' · ')}
          </Text>
        ) : null}
        {fridayAlone && (!excused || discreet) ? (
          <Text variant="caption" tone="muted" testID="home-friday-note">
            {t('fastingRules.dislikedDetail.friday_alone')}
          </Text>
        ) : null}
      </Card>
    </View>
  );
}
