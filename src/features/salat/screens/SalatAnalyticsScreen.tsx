import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, View } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { civil } from '@/features/events/logic/text';
import {
  useDiscreet,
  useExcusedDates,
  useShownDone,
} from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { useLang } from '@/features/settings/langStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { Segmented } from '@/ui/Inputs';
import { EmptyState } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { AnalyticsControls, MonthPicker } from '../components/analytics/AnalyticsControls';
import { AnalyticsSummary } from '../components/analytics/AnalyticsSummary';
import { InfoSheet, type InfoTopic } from '../components/analytics/InfoSheet';
import { JourneyView } from '../components/analytics/JourneyView';
import { KazaInsightsCard } from '../components/analytics/KazaInsightsCard';
import {
  BounceBackCard,
  HowPrayedCard,
  MissedReasonsCard,
  WeekdayCard,
} from '../components/analytics/Patterns';
import { PerPrayerCards } from '../components/analytics/PerPrayerCards';
import { useCalendarFlowers } from '@/features/rayhanah/hooks/useHerChoices';
import { PrayerHeatmap } from '../components/analytics/PrayerHeatmap';
import { KazaDebtChart, MosqueTrendChart } from '../components/analytics/TrendCharts';
import {
  useBounceBack,
  useDebtHistory,
  useDebtInsights,
  useJourney,
  useSalatAnalytics,
  useSalatDebt,
  useStatsResets,
} from '../hooks/useSalatReads';
import { analyticsWindow, excusedInWindow, monthOf, type MonthSel } from '../logic/analytics';
import { hasDebtMoves } from '../logic/analyticsCharts';
import { salatToday } from '../logic/salatDay';

const DAY_KEYS = ['dayFri', 'daySat', 'daySun', 'dayMon', 'dayTue', 'dayWed', 'dayThu'] as const;

/**
 * Salat analytics (the website's SalatAnalytics page) for a period or a calendar month. It opens on the month of
 * today's prayer date, as the website does, so someone who started recently is not measured against days before
 * they began. Stats: summary, per prayer, patterns, kaza, mosque and the 90-day heatmap. Journey: phases and
 * the reset tracker. The server counts everything; the screen draws it.
 */
const NO_DAYS: ReadonlySet<string> = new Set();

export function SalatAnalyticsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const auth = useAuth();
  const sister = useAccountGender() === 'female';
  // The clock moves when the app comes back (web: the page re-reads on focus), so a screen left open across
  // Fajr asks for the new prayer date; never while it is on screen.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, []);
  const today = salatToday(now);
  const [view, setView] = useState<'stats' | 'journey'>('stats');
  const [days, setDays] = useState(30);
  const [month, setMonth] = useState<MonthSel | null>(() => monthOf(today));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => Number(today.slice(0, 4)));
  const [info, setInfo] = useState<InfoTopic | null>(null);

  const span = analyticsWindow(month, days, today);
  const { data, isLoading, isError } = useSalatAnalytics(span.days, now, span.until);
  const { data: debt } = useSalatDebt();
  const { data: debtHistory } = useDebtHistory(span.days, now, span.until);
  const { data: insights } = useDebtInsights();
  const { data: bounce } = useBounceBack(now);
  const journey = useJourney(now);
  const excusedDates = useExcusedDates();
  const shownDone = useShownDone(now);
  const discreet = useDiscreet();
  const flowers = useCalendarFlowers();
  const excused = excusedDates.known
    ? excusedInWindow(excusedDates.whole, { days: span.days, until: span.until ?? today })
    : null;
  const resets = useStatsResets();
  const since = resets.data?.salat?.date ?? null;
  const dayLabels = DAY_KEYS.map((k) => t(`salatAnalytics.${k}`));
  const openDay = (date: string) => router.push({ pathname: '/salat', params: { date } });

  return (
    <Screen scroll edges={['top', 'left', 'right']}>
      <View className="flex-row items-center gap-2 pb-2">
        <IconButton
          icon="chevron-start"
          label={t('common.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/salat'))}
        />
        <Text variant="title" display weight="bold" className="flex-1" accessibilityRole="header">
          {t('salatAnalytics.title')}
        </Text>
      </View>

      {auth.status !== 'signed_in' ? (
        <EmptyState
          icon="cloud"
          title={t('salatTracker.guestTitle')}
          message={t('salatTracker.guestBody')}
          action={
            <Button
              label={t('common.signIn')}
              onPress={() => router.push('/sign-in')}
              testID="analytics-sign-in"
            />
          }
        />
      ) : (
        <View className="gap-4 pb-8">
          <Text variant="caption" tone="muted" className="text-center italic">
            {t('common.analyticsIntention')}
          </Text>
          {since ? (
            <View className="flex-row flex-wrap items-center gap-2" testID="since-chip">
              <View className="rounded-full bg-emerald/15 px-2.5 py-0.5">
                <Text variant="caption" weight="bold" tone="emerald">
                  {t('freshStart.sinceChip', {
                    date: civil(since, lang, { day: 'numeric', month: 'short', year: 'numeric' }),
                  })}
                </Text>
              </View>
              <Text variant="caption" tone="muted" className="flex-1">
                {t('freshStart.sinceNote')}
              </Text>
            </View>
          ) : null}
          <Segmented
            options={[
              { value: 'stats', label: t('salatAnalytics.viewStats') },
              { value: 'journey', label: t('salatAnalytics.viewJourney') },
            ]}
            value={view}
            onChange={setView}
            testID="analytics-view"
          />
          <AnalyticsControls
            days={days}
            month={month}
            pickerOpen={pickerOpen}
            lang={lang}
            onPeriod={(p) => {
              setDays(p);
              setMonth(null);
              setPickerOpen(false);
            }}
            onTogglePicker={() => setPickerOpen((o) => !o)}
          />
          {pickerOpen ? (
            <MonthPicker
              year={pickerYear}
              selected={month}
              today={today}
              lang={lang}
              onYear={(d) => setPickerYear((y) => y + d)}
              onPick={(m) => {
                setMonth(m);
                setPickerOpen(false);
              }}
            />
          ) : null}

          {view === 'stats' ? (
            <>
              {isLoading ? (
                <View className="gap-3" testID="analytics-loading">
                  <Skeleton height={96} radius={16} />
                  <Skeleton height={160} radius={16} />
                </View>
              ) : null}
              {isError && !data ? (
                <Card className="p-6">
                  <Text tone="muted" className="text-center">
                    {t('salatAnalytics.loadError')}
                  </Text>
                </Card>
              ) : null}
              {data ? (
                <>
                  <AnalyticsSummary
                    data={data}
                    days={days}
                    owed={debt?.totalOwed ?? 0}
                    sister={sister}
                    excused={excused}
                    discreet={discreet}
                    flowers={flowers}
                    lang={lang}
                  />
                  <PerPrayerCards data={data} discreet={discreet} lang={lang} />
                  {/* Discreet mode, which is also on until her days are known: on a short period an excused weekday
                      would read "-" here, and an excused date "0 of 0 prayers" in the mosque trend. */}
                  {discreet ? null : (
                    <WeekdayCard data={data} dayLabels={dayLabels} lang={lang} onInfo={setInfo} />
                  )}
                  <HowPrayedCard data={data} lang={lang} onInfo={setInfo} />
                  <MissedReasonsCard data={data} lang={lang} />
                  {hasDebtMoves(debtHistory) ? (
                    <KazaDebtChart rows={debtHistory} lang={lang} onInfo={setInfo} />
                  ) : null}
                  <KazaInsightsCard insights={insights} lang={lang} onInfo={setInfo} />
                  <BounceBackCard bounce={bounce} lang={lang} onInfo={setInfo} />
                  {!discreet && data.weeklyMosqueTrend.length > 0 ? (
                    <MosqueTrendChart rows={data.weeklyMosqueTrend} lang={lang} onInfo={setInfo} />
                  ) : null}
                  {/* Until her days are known an excused week would be blank, which says it. */}
                  {excusedDates.known ? (
                    <PrayerHeatmap
                      // An excused day is drawn as a full one, as on the website: a blank week would say it (rule 7).
                      days={data.calendarData.map((d) => ({
                        ...d,
                        completed: shownDone(d.date, d.completed),
                        logged: d.logged || excusedDates.whole.has(d.date),
                      }))}
                      flowers={flowers ? excusedDates.whole : NO_DAYS}
                      today={today}
                      dayLabels={dayLabels}
                      lang={lang}
                      onInfo={setInfo}
                      onOpenDay={openDay}
                    />
                  ) : null}
                </>
              ) : null}
            </>
          ) : (
            <JourneyView
              phases={journey.data}
              loading={journey.isLoading}
              resets={resets.data}
              resetsLoading={resets.isLoading}
              discreet={discreet}
              lang={lang}
              onInfo={setInfo}
            />
          )}
        </View>
      )}
      <InfoSheet topic={info} onClose={() => setInfo(null)} />
    </Screen>
  );
}
