import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { useLang } from '@/features/settings/langStore';
import { IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Skeleton } from '@/ui/Feedback';
import { EmptyState } from '@/ui/Layout';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { AnalyticsControls, MonthPicker } from '../components/analytics/AnalyticsControls';
import { AnalyticsSummary } from '../components/analytics/AnalyticsSummary';
import { PerPrayerCards } from '../components/analytics/PerPrayerCards';
import { useSalatAnalytics, useSalatDebt } from '../hooks/useSalatReads';
import { analyticsWindow, monthOf, type MonthSel } from '../logic/analytics';
import { salatToday } from '../logic/salatDay';

/**
 * Salat analytics (the website's SalatAnalytics page, stats view): the summary and one card per prayer for a
 * period or a calendar month. It opens on the month of today's prayer date, as the website does, so someone who
 * started recently is not measured against days before they began. Patterns, kaza charts and the journey
 * follow in P4-12b.
 */
export function SalatAnalyticsScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const auth = useAuth();
  const sister = useAccountGender() === 'female';
  const [now] = useState(() => new Date());
  const today = salatToday(now);
  const [days, setDays] = useState(30);
  const [month, setMonth] = useState<MonthSel | null>(() => monthOf(today));
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => Number(today.slice(0, 4)));

  const span = analyticsWindow(month, days, today);
  const { data, isLoading, isError } = useSalatAnalytics(span.days, now, span.until);
  const { data: debt } = useSalatDebt();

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
        />
      ) : (
        <View className="gap-4 pb-8">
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
                days={month ? span.days : days}
                owed={debt?.totalOwed ?? 0}
                sister={sister}
                lang={lang}
              />
              <PerPrayerCards data={data} lang={lang} />
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}
