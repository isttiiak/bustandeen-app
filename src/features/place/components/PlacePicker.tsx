import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { usePlacePicker } from '../hooks/usePlacePicker';
import type { StoredPlace } from '../logic/places';

/**
 * "Use my location" or a city search, side by side, before any permission prompt (the website's
 * LocationPicker). The permission is asked only when "Use my location" is tapped; a refusal points to the
 * search, which always works.
 */
export function PlacePicker({ onSaved }: { onSaved?: (place: StoredPlace) => void }) {
  const { t } = useTranslation();
  const p = usePlacePicker(onSaved);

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

      <TextField
        label={t('prayerTimes.citySearchDesc')}
        value={p.query}
        onChangeText={p.setQuery}
        placeholder={t('prayerTimes.cityPlaceholder')}
        autoCapitalize="words"
        returnKeyType="search"
        onSubmitEditing={() => void p.search()}
        testID="place-query"
      />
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
      {p.suggestions.length > 0 ? (
        <View className="gap-2">
          <Text variant="small" tone="muted">
            {t('prayerTimes.pickCity')}
          </Text>
          {p.suggestions.map((s, i) => (
            <Option
              key={`${s.name}-${i}`}
              label={s.name}
              selected={false}
              onPress={() => p.pick(s)}
              testID={`place-suggestion-${i}`}
            />
          ))}
        </View>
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
