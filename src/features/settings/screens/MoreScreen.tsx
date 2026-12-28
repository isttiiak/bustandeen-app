import { ASR_MADHABS, CALC_METHODS, getAsrMadhab, getCalcMethod } from '@bustandeen/core';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Flower } from '@/features/rayhanah/components/Flower';
import { useDiscreet } from '@/features/rayhanah/hooks/useRayhanahExcuse';
import { useAccountGender } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { CalendarSettingsSheet } from '@/features/events/components/CalendarSettingsSheet';
import { useCalendarCountry } from '@/features/events/hooks/useCalendar';
import { useCalendarPrefs } from '@/features/events/store';
import { HIJRI_LABELS, HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriAnswers, useHijriChoice, useHijriToday } from '@/features/hijri/store';
import { setOnHome, useOnHome, type HomeSection } from '@/features/home/sections';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { RemindersNote } from '@/features/rayhanah/components/RemindersNote';
import { usePrayerRemindersState } from '@/features/notifications/components/PrayerRemindersRow';
import { useReminderSettings } from '@/features/notifications/store';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import { GoalSheet } from '@/features/zikr/components/GoalSheet';
import { useZikr, zikrStore } from '@/features/zikr/store';
import { digits } from '@/lib/format';
import { subscribePrefs } from '@/lib/prefs';
import { REDUCE_MOTION_MODES, uiPrefs, useUiPrefs, type ReduceMotionMode } from '@/lib/uiPrefs';
import { openPage } from '@/platform/openPage';
import { setThemeMode, useThemeMode } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/resolve';
import { color, type ThemeName } from '@/theme/tokens';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { Segmented, Switch } from '@/ui/Inputs';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { DayStartSetting } from '../components/DayStartSetting';
import { DesignReview } from '../components/DesignReview';
import { SettingSheet, SettingsGroup, SettingsRow } from '../components/SettingsList';
import { useDayStart } from '../dayStart';
import { setLang, useLang } from '../langStore';

// Settings, the last tab (P2-17a; put in groups 2026-12-28). Every row says its choice now; what needs room opens in a sheet
// or on its own page. Saved on the phone under the web's keys where the web has one (P2-14 syncs them). What belongs to one
// tracker only stays with that tracker. Prototype review switches follow in dev builds only.

// Mini preview of each theme (prototype): page, card and accent, read from the tokens.
function Swatch({ theme }: { theme: ThemeName }) {
  const dot = (name: Parameters<typeof color>[1]) => (
    <View style={{ backgroundColor: color(theme, name) }} className="h-3 w-3 rounded-full" />
  );
  return (
    <View
      style={{ backgroundColor: color(theme, 'void'), borderColor: color(theme, 'border') }}
      className="h-10 w-16 flex-row items-center justify-center gap-1 rounded-control border"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {dot('deep')}
      {dot('hero')}
      {dot('emerald')}
      {dot('gold')}
    </View>
  );
}

const PREVIEW: Partial<Record<ThemeMode, ThemeName>> = {
  dark: 'dark',
  light: 'light',
  night: 'night',
  sand: 'sand',
};

type SheetName = 'theme' | 'dayStart' | 'hijri' | 'fasting' | 'goal' | 'calendar';
const DAY_START_LABEL = {
  fajr: 'settings.dayStartFajr',
  midnight: 'settings.dayStartMidnight',
  maghrib: 'settings.dayStartMaghrib',
} as const;

/** The two trackers without a tab of their own. */
function TrackerTile(props: {
  icon: IconName;
  title: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <View className="flex-1">
      <Card
        onPress={props.onPress}
        accessibilityLabel={props.title}
        testID={props.testID}
        className="min-h-14 flex-row items-center gap-2.5 p-3"
      >
        <Icon name={props.icon} size={22} color="emerald" />
        <Text weight="bold" className="flex-1">
          {props.title}
        </Text>
      </Card>
    </View>
  );
}

/** For sisters. Discreet mode names it "Wellness", without the flower. */
function RayhanahRow() {
  const signedIn = useAuth().status === 'signed_in';
  const female = useAccountGender() === 'female';
  return signedIn && female ? <RayhanahTile /> : null;
}

function RayhanahTile() {
  const { t } = useTranslation();
  const router = useRouter();
  const discreet = useDiscreet();
  const title = t(discreet ? 'rayhanah.wellness' : 'rayhanah.title');
  return (
    <Card
      onPress={() => router.push('/rayhanah')}
      accessibilityLabel={title}
      testID="more-rayhanah"
      className="min-h-14 flex-row items-center gap-2.5 p-3"
    >
      {discreet ? <Icon name="leaf" size={22} color="emerald" /> : <Flower size={22} />}
      <Text weight="bold" className="flex-1">
        {title}
      </Text>
      <Icon name="chevron-end" size={18} mirrorInRtl />
    </Card>
  );
}

/** One part of the Home page, shown or not. */
function HomeSwitch(props: { icon: IconName; section: HomeSection; title: string }) {
  const on = useOnHome(props.section);
  return (
    <SettingsRow
      icon={props.icon}
      title={props.title}
      trailing={
        <Switch
          value={on}
          onValueChange={(v) => setOnHome(props.section, v)}
          label={props.title}
          testID={`settings-home-${props.section}`}
        />
      }
    />
  );
}

export function MoreScreen() {
  const lang = useLang();
  const mode = useThemeMode();
  const prefs = useUiPrefs();
  const zikr = useZikr();
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const close = () => setSheet(null);
  const calendarCountry = useCalendarCountry();
  const calendars = useCalendarPrefs(calendarCountry);
  const router = useRouter();
  const place = useSavedPlace();
  const auth = useAuth();
  const num = (n: number) => digits(n, lang);
  const { t } = useTranslation();
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  const dayStart = useDayStart();
  const prayerReminders = usePrayerRemindersState();
  const { suhoor, iftar } = useReminderSettings();
  const now = new Date();
  const answered = !!useHijriAnswers(now)?.active;
  const hijriChoice = useHijriChoice();
  const { hijri, named } = useHijriToday(now);
  const modes: { value: ThemeMode; label: string }[] = [
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'night', label: t('app.themeNight') },
    { value: 'sand', label: t('app.themeSand') },
    { value: 'light', label: t('settings.themeLight') },
    { value: 'system', label: t('app.themeSystem') },
    { value: 'daylight', label: t('app.themeDaylight') },
  ];
  const join = (...parts: (string | null | undefined | false)[]) =>
    parts.filter(Boolean).join(' · ');
  const hijriLabel = HIJRI_LABELS[hijriChoice as keyof typeof HIJRI_LABELS];
  // An answer about the month stands before the choice, so then only the date is said.
  const hijriMode = answered
    ? null
    : hijriChoice === null
      ? t('settings.hijriAuto')
      : hijriLabel && t(hijriLabel);

  return (
    <Screen scroll>
      <Text variant="h1">{t('app.moreTitle')}</Text>
      <Card className="overflow-hidden">
        {/* Only a guest is asked to sign in. While Firebase reads its session (`loading`) it is not known yet. */}
        <SettingsRow
          icon="user"
          title={t(auth.status === 'guest' ? 'common.signIn' : 'app.auth.account')}
          value={auth.user?.email ?? undefined}
          onPress={() => router.push('/sign-in')}
          testID="settings-sign-in"
        />
      </Card>
      <View className="flex-row gap-3">
        <TrackerTile
          icon="moon"
          title={t('fasting.title')}
          onPress={() => router.push('/fasting')}
          testID="more-fasting"
        />
        <TrackerTile
          icon="mosque"
          title={t('ramadan.title')}
          onPress={() => router.push('/ramadan')}
          testID="more-ramadan"
        />
      </View>
      <RayhanahRow />

      <SettingsGroup title={t('app.settings.home')}>
        <HomeSwitch icon="moon" section="fasting" title={t('home.quick.fasting')} />
        <HomeSwitch icon="mosque" section="today" title={t('home.timelineTitle')} />
        <HomeSwitch icon="book" section="verse" title={t('app.verseOfDay')} />
      </SettingsGroup>

      <SettingsGroup title={t('nav.prayerTimes')}>
        {/* The website's SavedLocationRow; the place screen has the Clear button and says where it is kept. */}
        <SettingsRow
          icon="location"
          title={t('settings.prayerLocation')}
          value={place ? placeLabel(place.name, lang) : t('place.notSet')}
          onPress={() => router.push('/place')}
          testID="settings-place"
        />
        <SettingsRow
          icon="sliders"
          title={t('app.settings.methodAndAsr')}
          value={join(
            CALC_METHODS.find((m) => m.id === method)?.label,
            ASR_MADHABS.find((m) => m.id === madhab)?.label
          )}
          onPress={() => router.push('/prayer-times?settings=1')}
          testID="settings-method"
        />
      </SettingsGroup>

      <SettingsGroup title={t('fasting.remindersTitle')}>
        <SettingsRow
          icon="bell"
          title={t('prayerReminders.title')}
          value={prayerReminders}
          onPress={() => router.push('/prayer-reminders')}
          testID="settings-prayer-reminders"
        />
        <SettingsRow
          icon="moon"
          title={t('app.settings.fastingReminders')}
          value={
            join(
              suhoor > 0 &&
                `${t('fasting.suhoorReminder')}: ${t('fasting.reminderMinutes', { n: num(suhoor) })}`,
              iftar && `${t('fasting.iftarReminder')}: ${t('settings.reduceMotionOn')}`
            ) || t('fasting.reminderOff')
          }
          onPress={() => setSheet('fasting')}
          testID="settings-fasting-reminders"
        />
      </SettingsGroup>

      <SettingsGroup title={t('app.settings.look')}>
        <SettingsRow
          icon="sun"
          title={t('settings.appearanceSection')}
          value={modes.find((m) => m.value === mode)?.label}
          onPress={() => setSheet('theme')}
          testID="settings-theme"
        />
        <SettingsRow icon="book" title={t('settings.language')}>
          <Segmented
            options={[
              { value: 'en', label: 'English' },
              { value: 'bn', label: 'বাংলা' },
            ]}
            value={lang}
            onChange={setLang}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title={t('app.settings.dates')}>
        <SettingsRow
          icon="moon"
          title={t('settings.hijriSection')}
          value={join(hijriMode, formatHijri(hijri, lang, named))}
          onPress={() => setSheet('hijri')}
          testID="settings-hijri"
        />
        <SettingsRow
          icon="clock"
          title={t('settings.dayStartSection')}
          value={t(DAY_START_LABEL[dayStart])}
          onPress={() => setSheet('dayStart')}
          testID="settings-day-start"
        />
        <SettingsRow
          icon="calendar"
          title={t('calendar.settings')}
          value={calendars.layers.map((k) => t(`calendar.calLong.${k}`)).join(', ')}
          onPress={() => setSheet('calendar')}
          testID="settings-calendar"
        />
      </SettingsGroup>

      <SettingsGroup title={t('home.quick.zikr')}>
        <SettingsRow
          icon="counter"
          title={t('zikrAnalytics.dailyTarget')}
          value={join(
            num(zikr.goal.dailyTarget),
            `${t('zikrAnalytics.graceDays')}: ${num(zikr.goal.graceDays)}`
          )}
          onPress={() => setSheet('goal')}
          testID="settings-goal"
        />
        <SettingsRow
          icon="book"
          title={t('settings.zikrLibrary')}
          value={num(zikr.list.length)}
          onPress={() => router.push('/zikr/library')}
          testID="settings-library"
        />
      </SettingsGroup>

      <SettingsGroup title={t('settings.accessibilitySection')}>
        <SettingsRow
          icon="bell"
          title={t('settings.vibration')}
          value={t('app.settings.vibrationDetail')}
          trailing={
            <Switch
              value={prefs.vibration}
              onValueChange={(v) => uiPrefs.setVibration(v)}
              label={t('settings.vibration')}
              testID="settings-vibration"
            />
          }
        />
        <SettingsRow
          icon="sparkles"
          title={t('settings.reduceMotion')}
          value={t('settings.reduceMotionDetail')}
        >
          <Segmented
            options={REDUCE_MOTION_MODES.map((m) => ({
              value: m,
              label: t(`settings.reduceMotion${m[0]!.toUpperCase()}${m.slice(1)}`),
            }))}
            value={prefs.reduceMotion}
            onChange={(v: ReduceMotionMode) => uiPrefs.setReduceMotion(v)}
          />
        </SettingsRow>
      </SettingsGroup>

      <SettingsGroup title={t('app.settings.about')}>
        <SettingsRow
          icon="pencil"
          title={t('app.settings.feedback')}
          value={t('app.settings.feedbackDetail')}
          onPress={() => void openPage('https://bustandeen.com/feedback')}
          link
          testID="settings-feedback"
        />
        <SettingsRow
          icon="lock"
          title={t('legal.privacy')}
          onPress={() => void openPage('https://bustandeen.com/privacy')}
          link
          testID="settings-privacy"
        />
        <SettingsRow
          icon="clipboard"
          title={t('legal.terms')}
          onPress={() => void openPage('https://bustandeen.com/terms')}
          link
          testID="settings-terms"
        />
        <SettingsRow
          icon="info"
          title={t('app.settings.version')}
          value={digits(Constants.expoConfig?.version ?? '-', lang)}
          testID="settings-version"
        />
      </SettingsGroup>

      {__DEV__ ? <DesignReview /> : null}

      <SettingSheet
        visible={sheet === 'theme'}
        onClose={close}
        title={t('settings.appearanceSection')}
        note={t('app.settings.appearanceNote')}
      >
        <View className="flex-row flex-wrap gap-3">
          {modes.map((m) => {
            const preview = PREVIEW[m.value];
            const selected = mode === m.value;
            return (
              <View key={m.value} className="w-[47%] grow">
                <PressableScale
                  haptic="select"
                  onPress={() => setThemeMode(m.value)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={m.label}
                  className={`min-h-24 items-center justify-center gap-2 rounded-card border p-3 ${
                    selected ? 'border-emerald bg-emerald/10' : 'border-border bg-deep'
                  }`}
                >
                  {preview ? (
                    <Swatch theme={preview} />
                  ) : (
                    <View className="h-10 w-16 items-center justify-center rounded-control border border-border bg-surface">
                      <Icon name={m.value === 'daylight' ? 'sun' : 'moon'} size={20} color="gold" />
                    </View>
                  )}
                  <Text variant="small" weight={selected ? 'bold' : 'medium'} tight>
                    {m.label}
                  </Text>
                </PressableScale>
              </View>
            );
          })}
        </View>
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'dayStart'}
        onClose={close}
        title={t('settings.dayStartSection')}
        note={t('settings.dayStartSubtitle')}
      >
        <DayStartSetting />
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'hijri'}
        onClose={close}
        title={t('settings.hijriSection')}
        note={t('settings.hijriSubtitle')}
      >
        <HijriDateSetting onLeave={close} />
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'fasting'}
        onClose={close}
        title={t('app.settings.fastingReminders')}
      >
        <FastingReminderSettings onLeave={close} heading={false} note={<RemindersNote />} />
      </SettingSheet>
      {/* A new key each time it opens, so the sheet starts from the saved goal. */}
      <GoalSheet
        key={sheet === 'goal' ? 'open' : 'closed'}
        visible={sheet === 'goal'}
        onClose={close}
        lang={lang}
        goal={zikr.goal}
        onSave={(g) => zikrStore().setGoal(g)}
      />
      <CalendarSettingsSheet
        visible={sheet === 'calendar'}
        onClose={close}
        country={calendarCountry}
      />
    </Screen>
  );
}
