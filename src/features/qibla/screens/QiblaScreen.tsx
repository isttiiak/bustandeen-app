import { calcQiblaBearing } from '@bustandeen/core';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PlacePicker } from '@/features/place/components/PlacePicker';
import { usePickerScreen } from '@/features/place/hooks/usePickerScreen';
import { usePlacePicker } from '@/features/place/hooks/usePlacePicker';
import { useSavedPlace } from '@/features/place/store';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { ArchHero } from '@/ui/Art';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

import { Dial } from '../components/Dial';
import { useQiblaCompass } from '../hooks/useQiblaCompass';
import type { AccuracyLevel } from '../logic/heading';

const ACCURACY_KEY: Record<AccuracyLevel, string> = {
  low: 'qibla.accuracyLow',
  medium: 'qibla.accuracyMedium',
  high: 'qibla.accuracyHigh',
};

/**
 * The Qibla compass (F-22, website `pages/QiblaCompass.tsx`), opened from the Prayer Times toolbar. One arch with
 * the title and, once there is a place, the dial; then the bearing card. The bearing is core's; the heading is the
 * phone's (D34). Native additions from doc 07 section 5: accuracy, the figure-eight prompt, a haptic when the phone
 * comes into line, and the screen kept awake while this screen is open.
 */
export function QiblaScreen() {
  useKeepAwake();
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const { scrollRef, onSuggested, saySaved } = usePickerScreen();
  const place = useSavedPlace();
  const picker = usePlacePicker();
  const n = (v: number) => digits(String(Math.round(v) % 360), lang);

  const bearing = place ? calcQiblaBearing(place.latitude, place.longitude) : null;
  const compass = useQiblaCompass(bearing, place);
  const active = compass.state === 'active';
  const aligned = compass.aligned;

  // "Refresh my location": the place picker's one fix, with the website's own error under the card.
  const [refreshError, setRefreshError] = useState('');
  const refresh = async () => {
    setRefreshError('');
    const ok = await picker.locate();
    if (!ok) setRefreshError(t('qibla.geoFailed'));
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/prayer-times'));
  const bearingText = bearing != null ? t('qibla.bearingLabel', { deg: n(bearing) }) : '';

  return (
    <Screen scroll form scrollRef={scrollRef} testID="qibla-screen">
      <View className="flex-row items-center">
        <IconButton icon="chevron-start" label={t('common.back')} onPress={back} />
      </View>

      <ArchHero testID="qibla-hero">
        <View className="items-center gap-1">
          <View className="h-14 w-14 items-center justify-center rounded-full border border-gold/30 bg-gold/10">
            <Icon name="compass" size={28} color="hero-gold" />
          </View>
          <Text variant="h1" tone="hero" className="mt-2 text-center" accessibilityRole="header">
            {t('qibla.title')}
          </Text>
          <Text variant="small" tone="hero" className="text-center opacity-75">
            {t('qibla.subtitle')}
          </Text>
        </View>

        {bearing != null ? (
          <View className="mt-4 items-center gap-4">
            {compass.state === 'needs-permission' ? (
              <View className="items-center gap-2">
                <Button
                  label={t('qibla.enableCompass')}
                  icon="compass"
                  onPress={compass.enable}
                  center
                  testID="qibla-enable"
                />
                <Text variant="caption" tone="hero" className="text-center opacity-75">
                  {t('qibla.permissionNote')}
                </Text>
              </View>
            ) : null}
            <Dial
              bearing={bearing}
              unwrapped={compass.unwrapped}
              active={active}
              aligned={aligned}
            />
            {aligned ? (
              <Text
                weight="bold"
                tone="heroGold"
                className="text-center"
                accessibilityLiveRegion="polite"
                testID="qibla-aligned"
              >
                {t('qibla.aligned')}
              </Text>
            ) : null}
          </View>
        ) : null}
      </ArchHero>

      {!place ? (
        <Card className="gap-3 p-4">
          <Text weight="semibold">{t('qibla.needLocation')}</Text>
          <PlacePicker onSaved={saySaved} onSuggested={onSuggested} />
        </Card>
      ) : null}

      {bearing != null ? (
        <Card className="items-center gap-3 p-4" testID="qibla-card">
          <Text
            className="text-center"
            accessibilityLabel={
              compass.heading != null
                ? `${bearingText}. ${t('qibla.headingLabel', { deg: n(compass.heading) })}`
                : bearingText
            }
            testID="qibla-bearing"
          >
            {bearingText}
          </Text>

          {active && compass.accuracy ? (
            <Text variant="small" tone="muted" className="text-center" testID="qibla-accuracy">
              {t('qibla.accuracy', { level: t(ACCURACY_KEY[compass.accuracy]) })}
            </Text>
          ) : null}

          {compass.calibrate ? (
            <View
              className="gap-1 self-stretch rounded-control border border-gold/30 bg-gold/10 p-3"
              testID="qibla-calibrate"
            >
              <Text variant="small" className="text-center">
                {t('qibla.calibrate')}
              </Text>
              <Text variant="small" tone="muted" className="text-center">
                {t('qibla.metal')}
              </Text>
            </View>
          ) : null}

          {compass.state === 'unsupported' ? (
            <View
              className="self-stretch rounded-control border border-gold/30 bg-gold/10 p-3"
              testID="qibla-unsupported"
            >
              <Text variant="small" className="text-center">
                {t('qibla.oldAndroid')}
              </Text>
            </View>
          ) : null}

          {compass.state === 'unavailable' ? (
            <View
              className="self-stretch rounded-control border border-gold/30 bg-gold/10 p-3"
              testID="qibla-no-sensor"
            >
              <Text variant="small" className="text-center">
                {t('qibla.noSensor')}
              </Text>
            </View>
          ) : null}

          {compass.state === 'denied' ? (
            <View
              className="items-center gap-2 self-stretch rounded-control border border-gold/30 bg-gold/10 p-3"
              testID="qibla-denied"
            >
              <Text variant="small" className="text-center">
                {t('qibla.permissionDenied')}
              </Text>
              <Button
                label={t('qibla.openSettings')}
                variant="secondary"
                onPress={compass.enable}
                center
                testID="qibla-open-settings"
              />
            </View>
          ) : null}

          <Button
            label={t('qibla.refreshLocation')}
            variant="quiet"
            icon="location"
            loading={picker.locating}
            onPress={() => void refresh()}
            center
            testID="qibla-refresh"
          />
          {refreshError ? (
            <Text variant="small" tone="danger" className="text-center">
              {refreshError}
            </Text>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}
