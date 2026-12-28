import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getSurah, loadSurah } from '@/content/quran/text';
import { digits } from '@/lib/format';
import type { Lang } from '@/lib/i18n';
import { ArchHero } from '@/ui/Art';
import { Text } from '@/ui/Text';

import { surahName } from '../logic/names';
import { ArabicText } from './ArabicText';

/** What a surah opens with in the scrolling views: its arch (web `SurahArch`), then the basmala where it has one. */
export function SurahArch({ surah, size, next }: { surah: number; size: number; next?: boolean }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const meta = getSurah(surah);
  const { bismillah } = loadSurah(surah);
  if (!meta) return null;
  const facts = [
    // No Bangla meaning until its source is decided (O27).
    lang === 'bn' ? null : meta.meaning,
    t('app.quran.ayahCount', { n: digits(meta.ayahs, lang) }),
  ];
  return (
    <View className={`mx-5 ${next ? 'mt-14' : 'mt-3'}`}>
      <ArchHero>
        <View className="items-center gap-1">
          <ArabicText size={32} line={1.8} align="center" onHero>
            {meta.arabic}
          </ArabicText>
          <Text
            variant="title"
            tone="hero"
            display
            weight="bold"
            accessibilityRole="header"
            className="text-center"
          >
            {surahName(meta, lang)}
          </Text>
          <Text variant="small" tone="hero" fullWidth className="self-stretch text-center">
            {facts.filter(Boolean).join(' · ')}
          </Text>
        </View>
      </ArchHero>
      {bismillah ? (
        <View className="pb-1 pt-5">
          <ArabicText size={size} line={2} align="center">
            {bismillah}
          </ArabicText>
        </View>
      ) : null}
    </View>
  );
}
