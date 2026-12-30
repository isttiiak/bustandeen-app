import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useAccountGender } from '@/features/auth/profile';
import { digits } from '@/lib/format';
import { translateReference } from '@/lib/reference';
import { openPage } from '@/platform/openPage';
import { ArchHero, LeafMark } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon, type IconName } from '@/ui/Icon';
import { PageHead } from '@/ui/PageHead';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { SettingsGroup, SettingsRow } from '../components/SettingsList';
import { useLang } from '../langStore';

// About Bustandeen (owner, 2026-12-31): the website's About page (`pages/About.tsx`) with its own words, and only what the
// app has. The website's words on export, installing and the location do not fit here, so those lines are the app's (`app.about`).

const FEATURES: { key: string; icon: IconName }[] = [
  { key: 'salatTracker', icon: 'mosque' },
  { key: 'prayerTimes', icon: 'clock' },
  { key: 'quranHabit', icon: 'book' },
  { key: 'hifzTracker', icon: 'star' },
  { key: 'zikrCounter', icon: 'counter' },
  { key: 'fastingTracker', icon: 'moon' },
  { key: 'rayhanah', icon: 'heart' },
];

/** Where the website's line promises too much: the rounded place can go to OpenStreetMap, and only a part of Rayhanah is
 *  encrypted on the server (not the dates, not pregnancy). */
const OWN_WORDS: Record<string, string> = {
  prayerTimes: 'app.about.times',
  rayhanah: 'app.about.rayhanah',
};

/** The website's founder address, as on its About page. */
const MAIL = 'istiak@bustandeen.com';

function Badge({ icon }: { icon: IconName }) {
  return (
    <View className="h-10 w-10 items-center justify-center rounded-full border border-emerald/30 bg-emerald/15">
      <Icon name={icon} size={20} color="emerald" />
    </View>
  );
}

function Section({
  icon,
  title,
  children,
}: {
  icon: IconName;
  title: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <Badge icon={icon} />
        <Text variant="lead" weight="bold" className="flex-1" accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </Card>
  );
}

export function AboutScreen() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  // As on the website: a brother's account is not shown Rayhanah.
  const brother = useAccountGender() === 'male';
  return (
    <Screen scroll testID="about">
      <PageHead
        title={t('about.heading')}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/more'))}
      />
      <ArchHero testID="about-hero">
        <View className="items-center gap-3">
          <View className="h-16 w-16 items-center justify-center rounded-full border border-hero-gold/40 bg-hero-gold/10">
            <LeafMark size={34} />
          </View>
          <Text variant="h2" tone="hero" display>
            Bustandeen
          </Text>
          <Text variant="title" tone="heroGold" accessibilityLanguage="ar">
            بستان + دين
          </Text>
          <Text variant="small" tone="hero" fullWidth className="self-stretch text-center">
            {t('about.bustandeenDefinition')}
          </Text>
          <View className="h-px w-16 bg-hero-gold/40" />
          <Text tone="hero" weight="medium" fullWidth className="self-stretch text-center">
            {t('about.hadithQuote')}
          </Text>
          <Text variant="caption" tone="heroGold" fullWidth className="self-stretch text-center">
            {translateReference('Ṣaḥīḥ al-Bukhārī 6464', lang)}
          </Text>
        </View>
      </ArchHero>

      <Section icon="leaf" title={t('about.intentionLabel')}>
        <Text tone="muted" fullWidth>
          {t('about.intentionText')}
        </Text>
      </Section>

      <Section icon="grid" title={t('app.about.inside')}>
        {FEATURES.filter((f) => !(brother && f.key === 'rayhanah')).map(({ key, icon }) => (
          <View
            key={key}
            className="flex-row gap-3 border-t border-border pt-3"
            testID={`about-${key}`}
          >
            <Icon name={icon} size={22} color="gold" />
            <View className="flex-1 gap-0.5">
              <Text weight="semibold">{t(`about.feature.${key}.title`)}</Text>
              <Text variant="small" tone="muted" fullWidth>
                {t(OWN_WORDS[key] ?? `about.feature.${key}.desc`)}
              </Text>
            </View>
          </View>
        ))}
      </Section>

      <Section icon="check" title={t('about.authenticityLabel')}>
        <Text tone="muted" fullWidth>
          {`${t('app.about.sources')} ${t('about.authenticityText2')}`}
        </Text>
        <Text tone="muted" fullWidth>
          {t('about.quranTextSource')}
        </Text>
      </Section>

      <SettingsGroup>
        <SettingsRow
          icon="book"
          title={t('about.referencesLink')}
          onPress={() => void openPage('https://bustandeen.com/references')}
          link
          testID="about-references"
        />
        <SettingsRow
          icon="lock"
          title={t('about.dataTitle')}
          value={t('app.about.data')}
          onPress={() => void openPage('https://bustandeen.com/privacy')}
          link
          testID="about-privacy"
        />
        <SettingsRow
          icon="info"
          title={t('about.helpTitle')}
          value={t('about.helpDesc')}
          onPress={() =>
            void openPage(`https://bayan.bustandeen.com/${lang === 'bn' ? 'bn/home' : 'home'}`)
          }
          link
          testID="about-help"
        />
      </SettingsGroup>

      <View className="items-center gap-3 px-4 pt-2">
        <Text tone="muted">{`${t('about.developedBy')} Istiak`}</Text>
        <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
          {t('about.founderNote')}
        </Text>
        <Button
          label={t('app.about.write')}
          icon="mail"
          variant="secondary"
          center
          onPress={() => void Linking.openURL(`mailto:${MAIL}`).catch(() => undefined)}
          testID="about-mail"
        />
        <Text variant="caption" tone="muted">
          {`${t('app.settings.version')} ${digits(Constants.expoConfig?.version ?? '-', lang)}`}
        </Text>
      </View>
    </Screen>
  );
}
