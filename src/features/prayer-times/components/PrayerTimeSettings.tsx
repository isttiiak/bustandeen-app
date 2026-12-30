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
import { useRouter } from 'expo-router';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

import { countryNameIn } from '@/features/hijri/logic/format';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { useSavedPlace } from '@/features/place/store';
import {
  SettingSheet,
  SettingsGroup,
  SettingsRow,
} from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { subscribePrefs } from '@/lib/prefs';
import { Option } from '@/ui/Inputs';
import { useToast } from '@/ui/Overlays';
import { Text } from '@/ui/Text';

import { asrSchoolName, methodName } from '../logic/methodName';
import { bumpPrayerSettings } from '../settingsStore';

/**
 * What changes the prayer times (website `PrayerTimeSettings.tsx`): the place, the calculation method and the ʿAṣr school.
 * One page in More, which the Prayer times page opens too. Saved on the phone under the website's keys
 * (`bustandeen_calc_method`, `bustandeen_asr_madhab`) through core. The website's Musafir row waits for Musafir mode (F-26).
 */
export function PrayerTimeSettings() {
  const { t } = useTranslation();
  const lang = useLang();
  const router = useRouter();
  const toast = useToast();
  const place = useSavedPlace();
  // Read from the phone, so the "usual times" card and settings sync show here too.
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  const [sheet, setSheet] = useState<'method' | 'asr' | null>(null);
  const close = () => setSheet(null);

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
    // Closed first: a toast is drawn under a sheet.
    close();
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
    <>
      <SettingsGroup>
        {/* The website's SavedLocationRow; the place screen has the Clear button and says where it is kept. */}
        <SettingsRow
          icon="location"
          title={t('settings.prayerLocation')}
          value={place ? placeLabel(place.name, lang) : t('place.notSet')}
          onPress={() => router.push('/place')}
          testID="settings-place"
        />
        <SettingsRow
          icon="sliders"
          title={t('salatSettings.calcMethodTitle')}
          value={methodName(t, method)}
          onPress={() => setSheet('method')}
          testID="settings-method"
        />
        <SettingsRow
          icon="sun"
          title={t('salatSettings.asrTitle')}
          value={asrSchoolName(t, madhab)}
          onPress={() => setSheet('asr')}
          testID="settings-asr"
        />
      </SettingsGroup>
      {calibrationNote ? (
        <Text variant="small" tone="muted" fullWidth testID="calc-method-matched">
          {calibrationNote}
        </Text>
      ) : null}
      <SettingSheet
        visible={sheet === 'method'}
        onClose={close}
        title={t('salatSettings.calcMethodTitle')}
        note={t('salatSettings.calcMethodDesc')}
      >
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
      </SettingSheet>
      <SettingSheet
        visible={sheet === 'asr'}
        onClose={close}
        title={t('salatSettings.asrTitle')}
        note={t('salatSettings.asrDesc')}
      >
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
      </SettingSheet>
    </>
  );
}
