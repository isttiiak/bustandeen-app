import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { ArchHero } from '@/ui/Art';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { OfflineNote, SectionTitle } from '@/ui/Layout';
import { PressableScale } from '@/ui/PressableScale';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { useQuranSite } from '../hooks/useQuranSite';

// The Quran tab until the app has its own reader (P6): it opens the website's Quran (BETA-01, D45).

/** No bottom edge: the tab bar below already keeps clear of the system bar. */
const EDGES = ['top', 'left', 'right'] as const;

const ROWS = [
  { page: 'goal', title: 'app.quranSite.goal', sub: 'app.quranSite.goalSub' },
  { page: 'khatam', title: 'quranTabs.khatam', sub: 'app.quranSite.khatamSub' },
  { page: 'hifz', title: 'quranTabs.hifz', sub: 'app.quranSite.hifzSub' },
] as const;

export function QuranScreen() {
  const { t } = useTranslation();
  const { open, problem } = useQuranSite();
  const opens = (name: string) => t('app.quranSite.opens', { name });

  return (
    <Screen scroll edges={EDGES} testID="quran-screen">
      <Text variant="h1">{t('home.quick.quran')}</Text>
      <View>
        <ArchHero>
          <View className="items-center gap-2">
            <Icon name="book" size={34} color="hero-gold" />
            <Text variant="h2" tone="hero" fullWidth className="self-stretch text-center">
              {t('app.quranSite.title')}
            </Text>
            <Text tone="hero" fullWidth className="self-stretch text-center">
              {t('app.quranSite.lead')}
            </Text>
          </View>
          <View className="mt-4 flex-row gap-3">
            <View className="flex-1">
              <Button
                fill
                iconEnd="external"
                label={t('quranTabs.read')}
                accessibilityLabel={opens(t('quranTabs.read'))}
                accessibilityRole="link"
                onPress={() => void open('read')}
                testID="quran-read"
              />
            </View>
            <View className="flex-1">
              <Button
                fill
                variant="secondary"
                iconEnd="external"
                label={t('quranTabs.listen')}
                accessibilityLabel={opens(t('quranTabs.listen'))}
                accessibilityRole="link"
                onPress={() => void open('listen')}
                testID="quran-listen"
              />
            </View>
          </View>
        </ArchHero>
        <View accessibilityLiveRegion="polite" className={problem ? 'mt-4' : ''}>
          {problem ? (
            <OfflineNote
              icon={problem === 'offline' ? 'offline' : 'alert'}
              message={t(
                problem === 'offline' ? 'salatTracker.needsConnection' : 'app.quranSite.failed'
              )}
            />
          ) : null}
        </View>
      </View>
      <SectionTitle>{t('app.quranSite.more')}</SectionTitle>
      <Card className="px-4 py-1">
        {ROWS.map(({ page, title, sub }, i) => (
          <PressableScale
            key={page}
            onPress={() => void open(page)}
            accessibilityRole="link"
            accessibilityLabel={`${opens(t(title))}, ${t(sub)}`}
            testID={`quran-${page}`}
            className={`min-h-tap flex-row items-center gap-3 py-2 ${i ? 'border-t border-border' : ''}`}
          >
            <View className="flex-1">
              <Text weight="semibold">{t(title)}</Text>
              <Text variant="small" tone="muted">
                {t(sub)}
              </Text>
            </View>
            <Icon name="external" size={18} color="gold" />
          </PressableScale>
        ))}
      </Card>
      <View className="flex-row gap-3">
        <Icon name="info" size={18} color="gold" />
        <Text variant="small" tone="muted" className="flex-1">
          {t('app.quranSite.account')}
        </Text>
      </View>
    </Screen>
  );
}
