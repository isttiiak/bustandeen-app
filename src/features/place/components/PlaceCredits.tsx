import { useTranslation } from 'react-i18next';
import { Linking, View } from 'react-native';

import { Icon } from '@/ui/Icon';
import { PressableScale } from '@/ui/PressableScale';
import { Text } from '@/ui/Text';

/** Names, not translated. */
const CITY_PAGES = [['GeoNames', 'https://www.geonames.org']] as const;
const BORDER_PAGES = [
  ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  ['Open Database License', 'https://opendatacommons.org/licenses/odbl/1-0/'],
] as const;

/** The pages as links of their own: a link inside the sentence would be smaller than a 48 dp target. */
function Links({ pages }: { pages: readonly (readonly [name: string, url: string])[] }) {
  return (
    <View className="flex-row flex-wrap gap-x-6">
      {pages.map(([name, url]) => (
        <PressableScale
          key={url}
          haptic={false}
          onPress={() => void Linking.openURL(url).catch(() => undefined)}
          accessibilityRole="link"
          accessibilityLabel={name}
          className="min-h-tap flex-row items-center gap-1.5"
        >
          <Text variant="caption" tone="gold" weight="semibold">
            {name}
          </Text>
          <Icon name="external" size={12} color="gold" />
        </PressableScale>
      ))}
    </View>
  );
}

/** GeoNames' terms for the city list (CC BY 4.0), then OpenStreetMap's for the outline of Bangladesh in core (D54). */
export function PlaceCredits() {
  const { t } = useTranslation();
  return (
    <>
      <View testID="city-credit">
        <Text variant="caption" tone="muted">
          {t('place.credit')}
        </Text>
        <Links pages={CITY_PAGES} />
      </View>
      <View testID="border-credit">
        <Text variant="caption" tone="muted">
          {t('place.borderCredit')}
        </Text>
        <Links pages={BORDER_PAGES} />
      </View>
    </>
  );
}
