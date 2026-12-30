import '../global.css';

import { Stack } from 'expo-router';
import { LogBox } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ClosedAccountGate } from '@/features/auth/components/ClosedAccountGate';
import { ServerDataProvider } from '@/features/auth/ServerDataProvider';
import { useProfileRefresh } from '@/features/auth/hooks/useProfileRefresh';
import { useAuthStart } from '@/features/auth/store';
import { ErrorScreen } from '@/features/errors/ErrorScreen';
import { installErrorHooks, useTrackRoute } from '@/features/errors/reporting';
import { DayReminders } from '@/features/notifications/hooks/useDayReminderSync';
import { EveningReminder } from '@/features/notifications/hooks/useEveningReminderSync';
import { FastingReminders } from '@/features/notifications/hooks/useFastingReminderSync';
import { MonthReminders } from '@/features/notifications/hooks/useMonthReminderSync';
import { PrayerReminders } from '@/features/notifications/hooks/usePrayerReminderSync';
import { Onboarding } from '@/features/onboarding/screens/Onboarding';
import { startPrayerPlace } from '@/features/place/store';
import { I18nProvider } from '@/features/settings/I18nProvider';
import { usePrefsSync } from '@/features/settings/prefsSync';
import { useHijriSync } from '@/features/hijri/store';
import { UpdateGate } from '@/features/update/components/UpdateGate';
import { useUpdateCheck } from '@/features/update/store';
import { useZikrSync } from '@/features/zikr/sync';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { MotionPreference } from '@/ui/motion';
import { ToastProvider } from '@/ui/Overlays';

// react-native-css-interop (NativeWind, D14) reads React Native's deprecated `ImageBackground` when it
// loads, which logs this dev-only warning on every start. Hidden so real warnings stay visible; if
// React Native removes ImageBackground, NativeWind must be updated or replaced (doc 00, G1).
LogBox.ignoreLogs(['ImageBackground is deprecated']);

// Crash reports for uncaught errors and unhandled promise failures (release builds only).
installErrorHooks();

// Prayer defaults kept for someone who already had a place, then the zone map if a place is saved (the
// website's main.tsx; TIME-03 P1-05).
startPrayerPlace();

/** A screen that crashes while drawing shows a calm error screen instead of a blank app. */
export const ErrorBoundary = ErrorScreen;

export default function RootLayout() {
  useTrackRoute();
  useUpdateCheck();
  useAuthStart();
  useProfileRefresh();
  useZikrSync();
  useHijriSync();
  usePrefsSync();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ServerDataProvider>
        <I18nProvider>
          <ThemeProvider>
            <ToastProvider>
              <MotionPreference />
              <FastingReminders />
              <MonthReminders />
              <DayReminders />
              <EveningReminder />
              <PrayerReminders />
              <Stack
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: 'transparent' },
                }}
              />
              <Onboarding />
              <ClosedAccountGate />
              <UpdateGate />
            </ToastProvider>
          </ThemeProvider>
        </I18nProvider>
      </ServerDataProvider>
    </GestureHandlerRootView>
  );
}
