import { getAsrMadhab, getCalcMethod } from '@bustandeen/core';
import { useRouter } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Initial } from '@/features/auth/components/ProfileHead';
import { useAccountName } from '@/features/auth/profile';
import { useAuth } from '@/features/auth/store';
import { formatHijri } from '@/features/hijri/logic/format';
import { useHijriToday } from '@/features/hijri/store';
import { replayStory } from '@/features/onboarding/store';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import { asrSchoolName, methodName } from '@/features/prayer-times/logic/methodName';
import { RayhanahMoreCard } from '@/features/rayhanah/components/MoreCard';
import { subscribePrefs } from '@/lib/prefs';
import { useUiPrefs } from '@/lib/uiPrefs';
import { useThemeMode } from '@/theme/ThemeProvider';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { DesignReview } from '../components/DesignReview';
import { SettingsGroup, SettingsRow } from '../components/SettingsList';
import { themeModes } from '../components/themeModes';
import { useDayStart } from '../dayStart';
import { DAY_START_LABEL } from '../dayStartLabel';
import { useLang } from '../langStore';
import { SECTION_TITLE, SETTINGS_SECTIONS, type SettingsSection } from '../sections';

// More, the last tab: who is signed in, the trackers without a tab or a card on Home, then the settings in seven rows
// (owner, 2026-12-30). Each row says what it holds or its choice now and opens its own page (`SectionPages`). Prototype
// review switches follow in dev builds only.

const ICONS: Record<SettingsSection, IconName> = {
  reminders: 'bell',
  place: 'location',
  dates: 'calendar',
  look: 'sun',
  home: 'home',
  motion: 'sparkles',
  help: 'info',
};

/** The person's own card. Only a guest is asked to sign in; while Firebase reads its session (`loading`) it is not
 *  known yet who it is. */
function AccountCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth();
  const name = useAccountName() ?? auth.user?.email;
  const open = () => router.push('/sign-in');
  if (auth.status === 'guest') {
    return (
      <Card className="overflow-hidden">
        <SettingsRow
          icon="user"
          title={t('common.signIn')}
          onPress={open}
          testID="settings-sign-in"
        />
      </Card>
    );
  }
  const title = name ?? t('app.profile.title');
  return (
    <PressableScale
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${t('app.profile.open')}`}
      testID="settings-sign-in"
      className="min-h-20 flex-row items-center gap-3 rounded-card bg-hero p-4"
    >
      <Initial name={name ?? ''} />
      <View className="flex-1">
        <Text variant="lead" weight="bold" tone="hero" fullWidth>
          {title}
        </Text>
        <Text variant="small" tone="hero" fullWidth className="opacity-90">
          {t('app.profile.open')}
        </Text>
      </View>
      <Icon name="chevron-end" size={20} color="hero-ink" mirrorInRtl />
    </PressableScale>
  );
}

/** Until the phone test is over; then Ramadan is on Home only, in its month (owner, D62). */
function RamadanCard() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View className="flex-1">
      <Card
        onPress={() => router.push('/ramadan')}
        accessibilityLabel={t('ramadan.title')}
        testID="more-ramadan"
        containerClassName="grow"
        className="min-h-28 grow justify-between gap-3 p-4"
      >
        <Icon name="mosque" size={40} color="emerald" />
        <Text variant="lead" display weight="bold" fullWidth>
          {t('ramadan.title')}
        </Text>
      </Card>
    </View>
  );
}

/** What each row says under its name: its choices now, or what is on its page. */
function useSectionValues(): Record<SettingsSection, string> {
  const { t } = useTranslation();
  const lang = useLang();
  const mode = useThemeMode();
  const prefs = useUiPrefs();
  const place = useSavedPlace();
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  const dayStart = useDayStart();
  const { hijri, named } = useHijriToday(new Date());
  const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ');
  return {
    reminders: t('app.settings.remindersDetail'),
    place: join(
      place ? placeLabel(place.name, lang) : t('place.notSet'),
      methodName(t, method),
      asrSchoolName(t, madhab)
    ),
    dates: join(formatHijri(hijri, lang, named), t(DAY_START_LABEL[dayStart])),
    look: join(
      themeModes(t).find((m) => m.value === mode)?.label,
      lang === 'bn' ? 'বাংলা' : 'English'
    ),
    home: t('app.settings.homeDetail'),
    motion: t(prefs.vibration ? 'app.settings.vibrationOn' : 'app.settings.vibrationOff'),
    help: t('app.settings.helpDetail'),
  };
}

export function MoreScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const values = useSectionValues();
  return (
    <Screen scroll>
      <Text variant="h1">{t('app.moreTitle')}</Text>
      <AccountCard />
      <View className="flex-row gap-3">
        <RayhanahMoreCard />
        <RamadanCard />
      </View>
      <SettingsGroup title={t('app.settings.title')}>
        {SETTINGS_SECTIONS.map((section) => (
          <SettingsRow
            key={section}
            icon={ICONS[section]}
            title={t(SECTION_TITLE[section])}
            value={values[section]}
            onPress={() => router.push({ pathname: '/settings/[section]', params: { section } })}
            testID={`settings-open-${section}`}
          />
        ))}
      </SettingsGroup>
      <SettingsGroup>
        <SettingsRow
          icon="leaf"
          title={t('onboarding.again')}
          onPress={() => {
            router.navigate('/');
            replayStory();
          }}
          testID="settings-introduction"
        />
      </SettingsGroup>
      {__DEV__ ? <DesignReview /> : null}
    </Screen>
  );
}
