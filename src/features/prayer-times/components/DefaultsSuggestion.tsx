import {
  acceptPrayerDefaultsSuggestion,
  CALC_METHODS,
  dismissPrayerDefaultsSuggestion,
  getPrayerDefaultsSuggestion,
  type AsrMadhab,
} from '@bustandeen/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { countryNameIn } from '@/features/hijri/logic/format';
import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Text } from '@/ui/Text';

import { bumpPrayerSettings } from '../settingsStore';

/**
 * The one-time card for people who had prayer times before the country defaults (website
 * `PrayerDefaultsSuggestion.tsx`): their timetable was kept, and this offers what most mosques in their country
 * use. Either button hides it for good; so does choosing a method or ʿAṣr school in the settings.
 */
export function DefaultsSuggestion() {
  const { t } = useTranslation();
  const lang = useLang();
  const [suggestion, setSuggestion] = useState(getPrayerDefaultsSuggestion);
  if (!suggestion) return null;

  const country = countryNameIn(suggestion.countryCode, lang);
  const methodLabel = (id: string) => CALC_METHODS.find((m) => m.id === id)?.label ?? id;
  const asrLabel = (a: AsrMadhab) =>
    a === 'hanafi' ? t('prayerTimes.defaults.asrHanafi') : t('prayerTimes.defaults.asrStandard');

  return (
    <Card className="gap-3 border-gold/40 p-4" testID="prayer-defaults-suggestion">
      <View className="flex-row items-center gap-2">
        <Icon name="location" size={16} color="gold" />
        <Text variant="small" tone="gold" weight="bold" className="flex-1">
          {t('prayerTimes.defaults.title', { country })}
        </Text>
      </View>
      <Text variant="small" tone="muted">
        {t('prayerTimes.defaults.body', {
          country,
          method: methodLabel(suggestion.suggested.method),
          asr: asrLabel(suggestion.suggested.asr),
          currentMethod: methodLabel(suggestion.current.method),
          currentAsr: asrLabel(suggestion.current.asr),
        })}
      </Text>
      <View className="flex-row flex-wrap gap-2">
        <Button
          label={t('prayerTimes.defaults.accept')}
          onPress={() => {
            acceptPrayerDefaultsSuggestion();
            setSuggestion(null);
            bumpPrayerSettings();
          }}
        />
        <Button
          label={t('prayerTimes.defaults.keep')}
          variant="secondary"
          onPress={() => {
            dismissPrayerDefaultsSuggestion();
            setSuggestion(null);
          }}
        />
      </View>
    </Card>
  );
}
