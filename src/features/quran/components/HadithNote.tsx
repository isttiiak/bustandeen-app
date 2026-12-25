import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { Text } from '@/ui/Text';

// The three narrations of the website's Quran home and khatam pages. The texts are the website's, in the locale files; the
// citations and grades are its register's (`data/references/registry.ts`, all "verified"). A new or changed one goes into the
// website first (CLAUDE.md rule 3).
const HADITH = {
  reward: { text: 'quranHabit.hadithReward', source: 'Jāmiʿ at-Tirmidhī 2910, Ṣaḥīḥ (al-Albānī)' },
  best: { text: 'quranHabit.hadithBest', source: 'Ṣaḥīḥ al-Bukhārī 5027' },
  recite: { text: 'quranKhatam.reciteQuote', source: 'Ṣaḥīḥ Muslim 804' },
} as const;

export function HadithNote({ id }: { id: keyof typeof HADITH }) {
  const { t, i18n } = useTranslation();
  const { text, source } = HADITH[id];
  return (
    <View accessible>
      <Text variant="small" tone="muted">
        {t(text)}
      </Text>
      <Text variant="caption" tone="faint">
        {translateReference(source, i18n.language as Lang)}
      </Text>
    </View>
  );
}
