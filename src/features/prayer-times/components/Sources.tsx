import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { translateReference } from '@/lib/reference';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

import { SOURCE_REFS } from '../logic/timeline';

/** What the times and windows rest on, collapsed by default (website `PrayerSources.tsx`). */
export function Sources({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <Card className="overflow-hidden">
      <PressableScale
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t('prayerTimes.sourcesTitle')}
        className="min-h-tap flex-row items-center gap-2 p-4"
        testID="prayer-sources-toggle"
      >
        <Icon name="info" size={16} color="gold" />
        <Text variant="caption" tone="muted" weight="semibold" className="flex-1 uppercase">
          {t('prayerTimes.sourcesTitle')}
        </Text>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color="ink" />
      </PressableScale>
      {open ? (
        <View className="gap-2 px-4 pb-4">
          <Text variant="caption" tone="muted">
            <Text variant="caption" weight="semibold">
              {`${t('prayerTimes.sourcesPrayerTimesLabel')}: `}
            </Text>
            {t('prayerTimes.sourcesPrayerTimesDesc')}
          </Text>
          {SOURCE_REFS.map((s) => (
            <View key={s.key} className="gap-0.5">
              <Text variant="caption" weight="semibold">
                {`${t(s.label)}:`}
              </Text>
              {s.refs.map((r) => (
                <PressableScale
                  key={r.url}
                  onPress={() => void Linking.openURL(r.url)}
                  accessibilityRole="link"
                  accessibilityLabel={`${translateReference(r.cite, lang)}, ${r.url.replace('https://', '')}`}
                  className="min-h-tap justify-center"
                >
                  <Text variant="caption" tone="muted">
                    {`${translateReference(r.cite, lang)} · `}
                    <Text variant="caption" tone="gold" className="underline">
                      {r.url.replace('https://', '')}
                    </Text>
                  </Text>
                </PressableScale>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}
