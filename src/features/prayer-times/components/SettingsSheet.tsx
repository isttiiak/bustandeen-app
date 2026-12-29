import {
  ASR_MADHABS,
  CALC_METHODS,
  countryTimeAdjustments,
  dismissPrayerDefaultsSuggestion,
  getAsrMadhab,
  getCalcMethod,
  regionCountry,
  regionPrayerDefaults,
  setAsrMadhab,
  setCalcMethod,
  timetableCountryAt,
  type AsrMadhab,
  type CalculationMethodId,
} from '@bustandeen/core';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { useWindowDimensions, View } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import { countryNameIn } from '@/features/hijri/logic/format';
import { PlacePicker } from '@/features/place/components/PlacePicker';
import { usePickerScreen } from '@/features/place/hooks/usePickerScreen';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import { useKeyboardHeight } from '@/features/quran/hooks/useKeyboardHeight';
import { useLang } from '@/features/settings/langStore';
import { subscribePrefs } from '@/lib/prefs';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Option } from '@/ui/Inputs';
import { SectionTitle } from '@/ui/Layout';
import { Sheet, useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { asrSchoolName, methodName } from '../logic/methodName';
import { bumpPrayerSettings } from '../settingsStore';

/**
 * Prayer time settings (website `PrayerTimeSettings.tsx`): only what changes the timetable: the place, the
 * calculation method and the ʿAṣr school. Saved on the phone under the website's keys (`bustandeen_calc_method`,
 * `bustandeen_asr_madhab`) through core. The website's Musafir row waits for Musafir mode (F-26).
 */
export function SettingsSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardHeight();
  const { scrollRef, onSuggested } = usePickerScreen();
  const place = useSavedPlace();
  // Read from the phone, so the "usual times" card and settings sync show here too.
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  const [changingPlace, setChangingPlace] = useState(false);

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setChangingPlace(false);
  }

  // What most mosques in the place's country use, marked in both lists: the country the defaults come from. Only at
  // the Myanmar border the defaults are Bangladesh's and nothing is marked, as Myanmar has no usual method in core.
  const country = regionCountry();
  const region = regionPrayerDefaults();
  const usual = country
    ? t('salatSettings.usualIn', { country: countryNameIn(country, lang) })
    : null;
  const withUsual = (name: string, isUsual: boolean) =>
    usual && isUsual ? `${name} · ${usual}` : name;
  // Where the place's country default is matched to its official timetable, say so. The country core's times take
  // their minutes from: Bangladesh within 500 m of its border, on both sides.
  const placeCountry = place ? timetableCountryAt(place.latitude, place.longitude) : null;
  const calibration = countryTimeAdjustments(placeCountry, method);
  const placeCountryName = placeCountry ? countryNameIn(placeCountry, lang) : '';
  const calibrationNote = !calibration
    ? null
    : calibration.iftarOnly
      ? t('salatSettings.matchedIftarOnly', { country: placeCountryName })
      : t('salatSettings.matchedTimetable', { country: placeCountryName });

  const updated = () => {
    // An explicit choice answers the one-time "your country usually…" card.
    dismissPrayerDefaultsSuggestion();
    bumpPrayerSettings();
    toast.show(t('salatSettings.timesUpdated'), 'success');
  };
  // Tapping the one already selected saves it too, as on the website: a default follows the place, a choice does not.
  const chooseMethod = (m: CalculationMethodId) => {
    setCalcMethod(m);
    updated();
  };
  const chooseMadhab = (m: AsrMadhab) => {
    setAsrMadhab(m);
    updated();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('prayerTimeSettings.title')}
      closeLabel={t('prayerTimeSettings.close')}
    >
      {/* Plain style props: NativeWind class names are not wired to the gesture-handler ScrollView. */}
      <ScrollView
        ref={scrollRef}
        style={{ maxHeight: height * 0.66 }}
        contentContainerStyle={{ gap: 24, paddingBottom: 12 + keyboard }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-2">
          <SectionTitle icon="location">{t('prayerTimeSettings.locationTitle')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('prayerTimeSettings.locationDesc')}
          </Text>
          {changingPlace ? (
            <View className="gap-2">
              <PlacePicker
                onSuggested={onSuggested}
                onSaved={() => {
                  setChangingPlace(false);
                  // The new place is named at the top.
                  scrollRef.current?.scrollTo({ y: 0, animated: false });
                  toast.show(t('prayerTimeSettings.locationUpdated'), 'success');
                }}
              />
              <Button
                label={t('common.cancel')}
                variant="quiet"
                onPress={() => setChangingPlace(false)}
              />
            </View>
          ) : (
            <View className="flex-row items-center gap-2 rounded-control border border-border bg-surface/50 p-3">
              <Icon name="location" size={18} color="emerald" />
              <Text className="flex-1" numberOfLines={1}>
                {placeLabel(place?.name ?? '', lang) || t('prayerTimeSettings.noLocation')}
              </Text>
              <Button
                label={place ? t('prayerTimes.change') : t('prayerTimes.setLocation')}
                variant="secondary"
                onPress={() => setChangingPlace(true)}
                testID="pt-settings-change-place"
              />
            </View>
          )}
        </View>

        <View className="gap-2">
          <SectionTitle icon="sliders">{t('salatSettings.calcMethodTitle')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('salatSettings.calcMethodDesc')}
          </Text>
          {CALC_METHODS.map((m) => (
            <Option
              key={m.id}
              label={withUsual(methodName(t, m.id), m.id === region.method)}
              description={m.id === method ? m.detail : undefined}
              selected={m.id === method}
              onPress={() => chooseMethod(m.id)}
              testID={`pt-method-${m.id}`}
            />
          ))}
          {calibrationNote ? (
            <Text variant="small" tone="muted" testID="calc-method-matched">
              {calibrationNote}
            </Text>
          ) : null}
        </View>

        <View className="gap-2">
          <SectionTitle icon="sun">{t('salatSettings.asrTitle')}</SectionTitle>
          <Text variant="small" tone="muted">
            {t('salatSettings.asrDesc')}
          </Text>
          {ASR_MADHABS.map((m) => (
            <Option
              key={m.id}
              label={withUsual(asrSchoolName(t, m.id), m.id === region.asr)}
              description={m.detail}
              selected={m.id === madhab}
              onPress={() => chooseMadhab(m.id)}
              testID={`pt-asr-${m.id}`}
            />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}
