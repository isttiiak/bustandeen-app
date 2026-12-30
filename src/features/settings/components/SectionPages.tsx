import { getAsrMadhab, getCalcMethod } from '@bustandeen/core';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { CalendarSettingsSheet } from '@/features/events/components/CalendarSettingsSheet';
import { useCalendarCountry } from '@/features/events/hooks/useCalendar';
import { useCalendarPrefs } from '@/features/events/store';
import { HIJRI_LABELS, HijriDateSetting } from '@/features/hijri/components/HijriDateSetting';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriAnswers, useHijriChoice, useHijriToday } from '@/features/hijri/store';
import { setOnHome, useOnHome, type HomeSection } from '@/features/home/sections';
import { FastingReminderSettings } from '@/features/notifications/components/FastingReminderSettings';
import { usePrayerRemindersState } from '@/features/notifications/components/PrayerRemindersRow';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import { asrSchoolName, methodName } from '@/features/prayer-times/logic/methodName';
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
import { SectionTitle } from '@/ui/Layout';
import { pickedBox, PickedMark } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { useDayStart } from '../dayStart';
import { DAY_START_LABEL } from '../dayStartLabel';
import { setLang, useLang } from '../langStore';
import type { SettingsSection } from '../sections';
import { DayStartSetting } from './DayStartSetting';
import { SettingSheet, SettingsGroup, SettingsRow } from './SettingsList';
import { themeModes } from './themeModes';

// What each row of More opens (owner, 2026-12-30). Every row says its choice now; what needs room opens in a sheet or on its
// own page. Saved on the phone under the web's keys where the web has one (P2-14 syncs them). What belongs to one tracker
// only stays with that tracker.

const joined = (...parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(' · ');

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

function Reminders() {
  const { t } = useTranslation();
  const router = useRouter();
  const prayerReminders = usePrayerRemindersState();
  return (
    <>
      <SettingsGroup>
        <SettingsRow
          icon="bell"
          title={t('prayerReminders.title')}
          value={prayerReminders}
          onPress={() => router.push('/prayer-reminders')}
          testID="settings-prayer-reminders"
        />
      </SettingsGroup>
      <View className="gap-2">
        <SectionTitle>{t('app.settings.fastingReminders')}</SectionTitle>
        <Card className="p-4">
          <FastingReminderSettings heading={false} />
        </Card>
      </View>
    </>
  );
}

function Place() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const place = useSavedPlace();
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  return (
    <SettingsGroup>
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
        value={joined(methodName(t, method), asrSchoolName(t, madhab))}
        onPress={() => router.push('/prayer-times?settings=1')}
        testID="settings-method"
      />
    </SettingsGroup>
  );
}

function Dates() {
  const { t } = useTranslation();
  const lang = useLang();
  const [sheet, setSheet] = useState<'hijri' | 'dayStart' | 'calendar' | null>(null);
  const close = () => setSheet(null);
  const calendarCountry = useCalendarCountry();
  const calendars = useCalendarPrefs(calendarCountry);
  const dayStart = useDayStart();
  const now = new Date();
  const answered = !!useHijriAnswers(now)?.active;
  const hijriChoice = useHijriChoice();
  const { hijri, named } = useHijriToday(now);
  const hijriLabel = HIJRI_LABELS[hijriChoice as keyof typeof HIJRI_LABELS];
  // An answer about the month stands before the choice, so then only the date is said.
  const hijriMode = answered
    ? null
    : hijriChoice === null
      ? t('settings.hijriAuto')
      : hijriLabel && t(hijriLabel);

  return (
    <>
      <SettingsGroup>
        <SettingsRow
          icon="moon"
          title={t('settings.hijriSection')}
          value={joined(hijriMode, formatHijri(hijri, lang, named))}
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
      <CalendarSettingsSheet
        visible={sheet === 'calendar'}
        onClose={close}
        country={calendarCountry}
      />
    </>
  );
}

function Look() {
  const { t } = useTranslation();
  const lang = useLang();
  const mode = useThemeMode();
  return (
    <>
      <View className="gap-3">
        <SectionTitle>{t('settings.appearanceSection')}</SectionTitle>
        <Text variant="small" tone="muted" fullWidth>
          {t('app.settings.appearanceNote')}
        </Text>
        <View className="flex-row flex-wrap gap-3">
          {themeModes(t).map((m) => {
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
                  className={`min-h-24 items-center justify-center gap-2 rounded-card p-3 ${pickedBox(selected)}`}
                >
                  {preview ? (
                    <Swatch theme={preview} />
                  ) : (
                    <View className="h-10 w-16 items-center justify-center rounded-control border border-border bg-surface">
                      <Icon name={m.value === 'daylight' ? 'sun' : 'moon'} size={20} color="gold" />
                    </View>
                  )}
                  <View className="flex-row items-center gap-2">
                    <PickedMark on={selected} />
                    <Text
                      variant="small"
                      weight={selected ? 'bold' : 'medium'}
                      tight
                      className="shrink"
                    >
                      {m.label}
                    </Text>
                  </View>
                </PressableScale>
              </View>
            );
          })}
        </View>
      </View>
      <SettingsGroup>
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
    </>
  );
}

function Home() {
  const { t } = useTranslation();
  return (
    <SettingsGroup>
      <HomeSwitch icon="mosque" section="today" title={t('home.timelineTitle')} />
      <HomeSwitch icon="book" section="verse" title={t('app.verseOfDay')} />
    </SettingsGroup>
  );
}

function Motion() {
  const { t } = useTranslation();
  const prefs = useUiPrefs();
  return (
    <SettingsGroup>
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
  );
}

function Help() {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <SettingsGroup>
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
  );
}

export const SECTION_PAGE: Record<SettingsSection, () => React.JSX.Element> = {
  reminders: Reminders,
  place: Place,
  dates: Dates,
  look: Look,
  home: Home,
  motion: Motion,
  help: Help,
};
