import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useLang } from '@/features/settings/langStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { useToast } from '@/ui/Overlays';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { PlaceCredits } from '../components/PlaceCredits';
import { PlacePicker } from '../components/PlacePicker';
import { usePickerScreen } from '../hooks/usePickerScreen';
import { useRenameRawPlace } from '../hooks/usePlacePicker';
import { placeLabel } from '../logic/placeLabel';
import { clearPlace, useSavedPlace } from '../store';

/**
 * Where prayer times are worked out for. The website keeps this on its Prayer Times page (first-run prompt and
 * settings drawer); the app has no such page yet, so Home's "Set Location" card and Settings open this screen.
 */
export function PlaceScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const lang = useLang();
  const place = useSavedPlace();
  useRenameRawPlace();
  const { scrollRef, onSuggested, saySaved } = usePickerScreen();
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <Screen scroll form scrollRef={scrollRef}>
      <View className="flex-row items-center gap-2">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
        <Text variant="title" display weight="bold" className="flex-1">
          {t('settings.prayerLocation')}
        </Text>
      </View>

      {place ? (
        <Card className="flex-row items-center gap-3 p-3">
          <Icon name="location" size={22} color="emerald" />
          <View className="flex-1">
            <Text weight="semibold">{placeLabel(place.name, lang)}</Text>
            <Text variant="caption" tone="muted">
              {t('place.storedOnPhone')}
            </Text>
          </View>
          <Button
            label={t('settings.clearLocation')}
            variant="danger"
            onPress={() => {
              clearPlace();
              toast.show(t('settings.toast.locationCleared'), 'success');
            }}
            testID="place-clear"
          />
        </Card>
      ) : (
        <Text weight="semibold">{t('prayerTimes.setLocationPrompt')}</Text>
      )}

      <PlacePicker
        onSaved={(p) => {
          saySaved(p);
          back();
        }}
        onSuggested={onSuggested}
      />

      <PlaceCredits />
    </Screen>
  );
}
