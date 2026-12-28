import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ViewInstance } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { usePlacePicker } from '../hooks/usePlacePicker';
import { placeLabel } from '../logic/placeLabel';
import { PLACE_INDEX, type StoredPlace } from '../logic/places';
import { prepareSearch } from '../logic/placeSearch';

/**
 * "Use my location" or a city search, side by side, before any permission prompt (the website's
 * LocationPicker). The permission is asked only when "Use my location" is tapped; a refusal points to the
 * search, which always works.
 */
export function PlacePicker({
  onSaved,
  onSuggested,
}: {
  onSaved?: (place: StoredPlace) => void;
  /** Cities are offered under the field: time to bring both above the keyboard. */
  onSuggested?: (field: ViewInstance) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const p = usePlacePicker(onSaved);
  const field = useRef<ViewInstance>(null);
  useEffect(() => prepareSearch(PLACE_INDEX), []);
  const onlyClose = p.suggestions.every((s) => s.match === 'close');

  return (
    <View className="gap-3">
      <Button
        label={t('place.useMyLocation')}
        icon="location"
        loading={p.locating}
        onPress={() => void p.locate()}
        fill
        testID="place-locate"
      />
      <Text variant="small" tone="muted">
        {p.lookup === 'osm' ? t('place.useMyLocationDescOsm') : t('place.useMyLocationDesc')}
      </Text>
      {p.locError ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {p.locError}
        </Text>
      ) : null}

      <View className="flex-row items-center gap-2">
        <View className="h-px flex-1 bg-border" />
        <Text variant="small" tone="muted">
          {t('prayerTimes.or')}
        </Text>
        <View className="h-px flex-1 bg-border" />
      </View>

      <View ref={field} collapsable={false}>
        <TextField
          label={t('prayerTimes.citySearchDesc')}
          value={p.query}
          onChangeText={p.type}
          placeholder={t('prayerTimes.cityPlaceholder')}
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={() => void p.search()}
          testID="place-query"
        />
      </View>
      {p.suggestions.length > 0 ? (
        <View className="gap-2" onLayout={() => field.current && onSuggested?.(field.current)}>
          <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
            {onlyClose ? t('prayerTimes.pickCloseCity') : t('prayerTimes.pickCity')}
          </Text>
          {p.suggestions.map((s, i) => (
            <Option
              key={`${s.latitude},${s.longitude}`}
              label={placeLabel(s.name, lang)}
              selected={false}
              onPress={() => p.pick(s)}
              testID={`place-suggestion-${i}`}
            />
          ))}
        </View>
      ) : null}
      <Button
        label={t('prayerTimes.search')}
        variant="secondary"
        loading={p.searching}
        disabled={!p.query.trim()}
        onPress={() => void p.search()}
        fill
        testID="place-search"
      />
      {p.searchError ? (
        <Text variant="small" tone="danger" accessibilityLiveRegion="polite">
          {p.searchError}
        </Text>
      ) : null}
      <Card className="gap-2 p-3">
        <Text variant="small" weight="bold">
          {t('prayerTimes.placeLookupTitle')}
        </Text>
        <View className="flex-row gap-2" accessibilityRole="radiogroup">
          {(['device', 'osm'] as const).map((mode) => (
            <View key={mode} className="flex-1">
              <Option
                label={
                  mode === 'device'
                    ? t('prayerTimes.placeLookupDevice')
                    : t('prayerTimes.placeLookupOsm')
                }
                description={
                  mode === 'device'
                    ? t('prayerTimes.placeLookupDeviceHint')
                    : t('prayerTimes.placeLookupOsmHint')
                }
                selected={p.lookup === mode}
                onPress={() => p.chooseLookup(mode)}
                testID={`place-lookup-${mode}`}
              />
            </View>
          ))}
        </View>
        <Text variant="caption" tone="muted">
          {p.lookup === 'device'
            ? t('prayerTimes.placeLookupDeviceNote')
            : t('prayerTimes.placeLookupOsmNote')}
        </Text>
      </Card>
    </View>
  );
}
