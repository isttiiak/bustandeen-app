import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { Text } from '@/ui/Text';

import type { Follow, TwoCountries } from '../logic/followCountry';
import { countryNameIn, inCountry } from '../logic/format';
import { followCountry, useHijriChoice, useTwoCountries } from '../store';

/** The two answers, the country the person is in first. */
function useAnswers(two: TwoCountries | null): { follow: Follow; label: string }[] {
  const { t } = useTranslation();
  const lang = useLang();
  if (!two) return [];
  return [
    { follow: 'place', label: t('hijriFollow.place', { country: countryNameIn(two.place, lang) }) },
    {
      follow: 'profile',
      label: t('hijriFollow.profile', { country: countryNameIn(two.profile, lang) }),
    },
  ];
}

/** On Home, once for each pair: the saved place is in another country than the profile's, and the date is on Automatic. */
export function CountryChoiceCard() {
  const { t } = useTranslation();
  const lang = useLang();
  const two = useTwoCountries();
  const own = useHijriChoice() !== null;
  const answers = useAnswers(two);
  if (!two || two.follow || own) return null;
  return (
    <Card className="gap-3 p-4" testID="home-hijri-country">
      <View className="flex-row items-start gap-3">
        <Icon name="calendar" size={22} color="gold" />
        <View className="flex-1 gap-1">
          <Text weight="semibold">{t('hijriFollow.title')}</Text>
          <Text variant="small" tone="muted">
            {t('hijriFollow.body', {
              profile: countryNameIn(two.profile, lang),
              place: inCountry(two.place, lang),
            })}
          </Text>
        </View>
      </View>
      {answers.map(({ follow, label }) => (
        <Button
          key={follow}
          variant="secondary"
          label={label}
          onPress={() => followCountry(two, follow)}
          fill
          testID={`home-hijri-country-${follow}`}
        />
      ))}
    </Card>
  );
}

/** The same choice in the date setting, under Automatic, to change it later. */
export function CountryChoice() {
  const { t } = useTranslation();
  const two = useTwoCountries();
  const own = useHijriChoice() !== null;
  const answers = useAnswers(two);
  if (!two || own) return null;
  return (
    <View
      className="gap-2 py-1"
      accessibilityRole="radiogroup"
      accessibilityLabel={t('hijriFollow.title')}
      testID="hijri-country"
    >
      <Text variant="small" tone="muted">
        {t('hijriFollow.title')}
      </Text>
      {answers.map(({ follow, label }) => (
        <Option
          key={follow}
          label={label}
          selected={(two.follow ?? 'profile') === follow}
          onPress={() => followCountry(two, follow)}
          testID={`hijri-country-${follow}`}
        />
      ))}
    </View>
  );
}
