import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import type { QuranDua } from '@/content/quran/special';
import type { Lang } from '@/lib/i18n';
import { translateReference } from '@/lib/reference';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Who made this dua of the Quran and when, with its reference (web `DuaContext`). The words are the website's. */
export function DuaStory({ dua }: { dua: QuranDua }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [open, setOpen] = useState(false);
  const cite = translateReference(dua.ref.text, lang);
  return (
    <View className="gap-3 self-stretch" testID="dua-story">
      <Button
        fill
        variant="secondary"
        icon="dua"
        iconEnd={open ? 'chevron-up' : 'chevron-down'}
        label={t('app.quranTexts.whyDua')}
        onPress={() => setOpen(!open)}
        testID="dua-story-open"
      />
      {open ? (
        <View className="rounded-card border border-gold/30 bg-deep px-4 pt-4">
          <Text variant="small" weight="bold" tone="gold">
            {dua.title[lang]}
          </Text>
          <Text variant="small" fullWidth className="mt-2" testID="dua-story-text">
            {dua.story[lang]}
          </Text>
          <PressableScale
            haptic={false}
            onPress={() => void Linking.openURL(dua.ref.url).catch(() => undefined)}
            accessibilityRole="link"
            accessibilityLabel={`${cite}, ${dua.ref.url.replace('https://', '')}`}
            className="min-h-tap flex-row items-center gap-1.5"
            testID="dua-story-source"
          >
            <Text variant="caption" tone="gold" weight="semibold" className="shrink">
              {cite}
            </Text>
            <Icon name="external" size={14} color="gold" />
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
}
