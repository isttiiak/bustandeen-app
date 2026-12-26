import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import type { TextProblem } from '../hooks/useTexts';
import { useTranslitPrefs } from '../store';

/** The āyah word by word in Latin letters (Quran Foundation's, unchanged). Nothing while it is off or not here yet. */
export function TranslitLine({ text, centered = false }: { text?: string; centered?: boolean }) {
  const { size } = useTranslitPrefs();
  if (!text) return null;
  return (
    <Text
      tone="gold"
      script="latin"
      fullWidth
      className={`self-stretch italic ${centered ? 'text-center' : ''}`}
      style={{ fontSize: size, lineHeight: Math.round(size * 1.6) }}
      testID="translit-line"
    >
      {text}
    </Text>
  );
}

/** What it is and whose, wherever the line is shown. */
export function TranslitCredit() {
  const { t } = useTranslation();
  return (
    <PressableScale
      haptic={false}
      accessibilityRole="link"
      onPress={() => void Linking.openURL('https://quran.com').catch(() => undefined)}
      className="min-h-tap justify-center py-2"
      testID="translit-credit"
    >
      <Text variant="caption" tone="muted" fullWidth className="text-center">
        {t('app.quranTexts.translit.source')}
      </Text>
    </PressableScale>
  );
}

/** One line above the text, in every view: the reader goes on without it. */
export function TranslitProblem({
  problem,
  onAgain,
}: {
  problem: TextProblem;
  onAgain: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2 border-b border-border/60 px-5">
      <Text variant="caption" tone="muted" className="flex-1" accessibilityLiveRegion="polite">
        {t(`app.quranTexts.translit.${problem}`)}
      </Text>
      <PressableScale
        onPress={onAgain}
        accessibilityRole="button"
        className="min-h-tap justify-center px-2"
        testID="translit-again"
      >
        <Text tight variant="small" weight="bold" tone="emerald">
          {t('app.quranTexts.tafsir.again')}
        </Text>
      </PressableScale>
    </View>
  );
}
