import {
  ASR_MADHABS,
  CALC_METHODS,
  dismissPrayerDefaultsSuggestion,
  formatTime,
  getAsrMadhab,
  getCalcMethod,
  placeToday,
  regionCountry,
  regionPrayerDefaults,
  setAsrMadhab,
  setCalcMethod,
} from '@bustandeen/core';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { countryNameIn } from '@/features/hijri/logic/format';
import { askPhone } from '@/features/notifications/components/ReminderNotice';
import { prayerTimesAt } from '@/features/notifications/hooks/usePrayerReminderSync';
import { PRAYERS, type Prayer } from '@/features/notifications/logic/prayerReminders';
import {
  choosePrayerReminder,
  choosePrayerReminders,
  reminderPermissionsNow,
  usePrayerReminders,
  useReminderPermissions,
} from '@/features/notifications/store';
import { usePlacePicker } from '@/features/place/hooks/usePlacePicker';
import { placeLabel } from '@/features/place/logic/placeLabel';
import { PLACE_INDEX } from '@/features/place/logic/places';
import { prepareSearch } from '@/features/place/logic/placeSearch';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { methodName } from '@/features/prayer-times/logic/methodName';
import { PRAYER_NAME_KEY } from '@/features/prayer-times/logic/timeline';
import { bumpPrayerSettings, usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { SettingSheet, SettingsRow } from '@/features/settings/components/SettingsList';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { subscribePrefs } from '@/lib/prefs';
import { askExactAlarms, askNotifications } from '@/platform/reminders';
import { Button } from '@/ui/Button';
import { Option, Segmented } from '@/ui/Inputs';
import { useToast } from '@/ui/Overlays';
import { pickedBox, PickedMark, usePickedShadow } from '@/ui/Picked';
import { PressableScale } from '@/ui/PressableScale';
import { LABEL_MAX_SCALE, Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import type { PageProps } from './FirstPages';
import { Page } from './Page';

// The pages about the person's place: where they pray, the times there, and reminders at those times. All of it stays on
// this phone (rule 6), saved by the same code as the Prayer times and Reminders pages.

export function PlacePage({
  top,
  stepOf,
  onNext,
  typing,
  onTyping,
}: PageProps & { typing: boolean; onTyping: (on: boolean) => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const p = usePlacePicker(onNext);
  useEffect(() => prepareSearch(PLACE_INDEX), []);
  const locate = async () => {
    // Refused, or not found: the city field is the way on, and the phone is not asked again.
    if ((await p.locate()) === false) onTyping(true);
  };
  // Nobody has to wait for the phone: a place found after the person went on would move them again.
  const { stopLocating } = p;
  useEffect(() => stopLocating, [stopLocating]);
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.placeTitle')}
      body={typing ? undefined : t('onboarding.placeBody')}
      testID="story-place"
      footer={
        <>
          {typing ? (
            // Once cities are offered they need the room above the keyboard, whose own key searches too.
            p.suggestions.length ? null : (
              <Button
                fill
                label={t('prayerTimes.search')}
                loading={p.searching}
                disabled={!p.query.trim()}
                onPress={() => void p.search()}
                testID="story-search"
              />
            )
          ) : (
            <>
              <Button
                fill
                icon="location"
                label={t('place.useMyLocation')}
                loading={p.locating}
                onPress={() => void locate()}
                testID="story-locate"
              />
              <Button
                fill
                variant="secondary"
                label={t('onboarding.placeType')}
                onPress={() => {
                  stopLocating();
                  onTyping(true);
                }}
                testID="story-type"
              />
              <Button
                fill
                variant="quiet"
                label={t('onboarding.notNow')}
                onPress={onNext}
                testID="story-not-now"
              />
            </>
          )}
        </>
      }
    >
      {typing ? (
        <View className="gap-3">
          {p.locError ? (
            <Text tone="muted" accessibilityLiveRegion="polite">
              {p.locError}
            </Text>
          ) : null}
          <TextField
            label={t('onboarding.placeType')}
            value={p.query}
            onChangeText={p.type}
            placeholder={t('prayerTimes.cityPlaceholder')}
            autoCapitalize="words"
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => void p.search()}
            error={p.searchError || undefined}
            testID="story-city"
          />
          {p.suggestions.length ? (
            <Text variant="small" tone="muted" accessibilityLiveRegion="polite">
              {p.suggestions.every((s) => s.match === 'close')
                ? t('prayerTimes.pickCloseCity')
                : t('onboarding.placePick')}
            </Text>
          ) : null}
          {p.suggestions.map((s, i) => (
            <Option
              key={`${s.latitude},${s.longitude}`}
              label={placeLabel(s.name, lang)}
              selected={false}
              onPress={() => p.pick(s)}
              testID={`story-city-${i}`}
            />
          ))}
        </View>
      ) : (
        <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
          {p.lookup === 'osm' ? t('place.useMyLocationDescOsm') : t('place.useMyLocationDesc')}
        </Text>
      )}
    </Page>
  );
}

/** Today's five times at the saved place, by the method and school in force. */
function useTimes(): Record<Prayer, Date | null> | null {
  const place = useSavedPlace();
  const version = usePlaceVersion();
  const rev = usePrayerSettingsRev();
  return useMemo(
    () => (place ? prayerTimesAt(place)(placeToday(new Date())) : null),
    // The versions stand for what core reads from storage, outside React.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
    [place, version, rev]
  );
}

const ASR_WORDS = { standard: 0, hanafi: 1 };
/** The schools by name, with when Asr begins for them (web `OnboardingPrayerStep`). */
const ASR_SCHOOLS = {
  standard: { name: 'onboarding.asrStandard', detail: 'onboarding.asrStandardDetail' },
  hanafi: { name: 'onboarding.asrHanafi', detail: 'onboarding.asrHanafiDetail' },
} as const;

export function TimesPage({ top, stepOf, onNext, onPlace }: PageProps & { onPlace: () => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const place = useSavedPlace();
  const times = useTimes();
  const method = useSyncExternalStore(subscribePrefs, getCalcMethod);
  const madhab = useSyncExternalStore(subscribePrefs, getAsrMadhab);
  const [open, setOpen] = useState(false);
  const country = regionCountry();
  const region = regionPrayerDefaults();
  const usual = country
    ? t('salatSettings.usualIn', { country: countryNameIn(country, lang) })
    : null;
  // Only a tap saves: a default follows the place, a choice does not.
  const changed = () => {
    dismissPrayerDefaultsSuggestion();
    bumpPrayerSettings();
  };
  // The city alone: "Your day in Dhaka".
  const name = place ? placeLabel(place.name, lang).split(',')[0] : '';
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.timesTitle', { place: name })}
      body={t('onboarding.timesBody')}
      testID="story-times"
      footer={
        <>
          <Button fill label={t('onboarding.timesOk')} onPress={onNext} testID="story-next" />
          <Button
            fill
            variant="quiet"
            label={t('onboarding.changePlace')}
            onPress={onPlace}
            testID="story-change-place"
          />
        </>
      }
    >
      <View className="gap-3">
        <View className="rounded-control border border-border bg-surface/50 px-4 py-1">
          {PRAYERS.map((p, i) => {
            const at = times?.[p];
            return (
              <View
                key={p}
                accessible
                className={`flex-row items-center justify-between py-1 ${i ? 'border-t border-border/60' : ''}`}
              >
                <Text weight="semibold">{t(PRAYER_NAME_KEY[p])}</Text>
                <Text tabular tight testID={`story-time-${p}`}>
                  {at ? digits(formatTime(at), lang) : '–'}
                </Text>
              </View>
            );
          })}
        </View>
        <View className="gap-2">
          <Text variant="small" weight="semibold">
            {t('salatSettings.asrTitle')}
          </Text>
          <Segmented
            options={[...ASR_MADHABS]
              .sort((a, b) => ASR_WORDS[a.id] - ASR_WORDS[b.id])
              .map((m) => ({ value: m.id, label: t(ASR_SCHOOLS[m.id].name) }))}
            value={madhab}
            onChange={(m) => {
              setAsrMadhab(m);
              changed();
            }}
            testID="story-asr"
          />
          <Text variant="small" tone="muted" fullWidth testID="story-asr-detail">
            {t(ASR_SCHOOLS[madhab].detail)}
          </Text>
        </View>
        <SettingsRow
          icon="sliders"
          title={t('salatSettings.calcMethodTitle')}
          value={
            usual && method === region.method
              ? `${methodName(t, method)} · ${usual}`
              : methodName(t, method)
          }
          onPress={() => setOpen(true)}
          testID="story-method"
        />
      </View>
      <SettingSheet
        visible={open}
        onClose={() => setOpen(false)}
        title={t('salatSettings.calcMethodTitle')}
        note={t('salatSettings.calcMethodDesc')}
      >
        {CALC_METHODS.map((m) => (
          <Option
            key={m.id}
            label={
              usual && m.id === region.method
                ? `${methodName(t, m.id)} · ${usual}`
                : methodName(t, m.id)
            }
            description={m.id === method ? m.detail : undefined}
            selected={m.id === method}
            onPress={() => {
              setCalcMethod(m.id);
              changed();
              setOpen(false);
            }}
            testID={`story-method-${m.id}`}
          />
        ))}
      </SettingSheet>
    </Page>
  );
}

export function RemindersPage({ top, stepOf, onNext }: PageProps) {
  const pickedShadow = usePickedShadow();
  const { t } = useTranslation();
  const lang = useLang();
  const toast = useToast();
  const times = useTimes();
  useReminderPermissions();
  const saved = usePrayerReminders();
  const [chosen, setChosen] = useState<readonly Prayer[]>(saved.prayers);
  const [part, setPart] = useState<'which' | 'exact'>('which');
  const [busy, setBusy] = useState(false);

  const yes = async () => {
    setBusy(true);
    await askPhone(() => askNotifications('prayer', t('prayerReminders.title')));
    setBusy(false);
    const allowed = reminderPermissionsNow();
    if (allowed?.notifications !== 'granted') {
      // Nothing is left switched on that the phone would not show.
      toast.show(t('onboarding.remindOff'));
      onNext();
      return;
    }
    PRAYERS.forEach((p) => choosePrayerReminder(p, chosen.includes(p)));
    choosePrayerReminders(true);
    if (allowed.exact) onNext();
    else setPart('exact');
  };
  const openSetting = async () => {
    await askPhone(askExactAlarms);
    onNext();
  };

  if (part === 'exact') {
    return (
      <Page
        key="exact"
        top={top}
        stepOf={stepOf}
        title={t('prayerReminders.exactTitle')}
        body={t('prayerReminders.exactBody')}
        testID="story-exact"
        footer={
          <>
            <Button
              fill
              label={t('prayerReminders.exactGo')}
              onPress={() => void openSetting()}
              testID="story-exact-go"
            />
            <Button
              fill
              variant="quiet"
              label={t('prayerReminders.exactNo')}
              onPress={onNext}
              testID="story-not-now"
            />
          </>
        }
      >
        <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
          {t('prayerReminders.exactNote')}
        </Text>
      </Page>
    );
  }
  return (
    <Page
      top={top}
      stepOf={stepOf}
      title={t('onboarding.remindTitle')}
      body={t('onboarding.remindBody')}
      testID="story-reminders"
      footer={
        <>
          <Button
            fill
            icon="bell"
            label={t('onboarding.remindYes')}
            loading={busy}
            disabled={!chosen.length}
            onPress={() => void yes()}
            testID="story-remind"
          />
          <Button
            fill
            variant="quiet"
            label={t('onboarding.notNow')}
            disabled={busy}
            onPress={onNext}
            testID="story-not-now"
          />
        </>
      }
    >
      <View className="gap-2">
        {PRAYERS.map((p) => {
          const on = chosen.includes(p);
          const at = times?.[p];
          const label = t(PRAYER_NAME_KEY[p]);
          const time = at ? digits(formatTime(at), lang) : '';
          return (
            <PressableScale
              key={p}
              haptic="select"
              onPress={() =>
                setChosen((c) => PRAYERS.filter((x) => (x === p ? !on : c.includes(x))))
              }
              accessibilityRole="checkbox"
              accessibilityLabel={time ? `${label}, ${time}` : label}
              accessibilityState={{ checked: on }}
              className={`min-h-tap flex-row items-center gap-3 rounded-control px-3 ${pickedBox(on)}`}
              shadow={pickedShadow(on)}
              testID={`story-remind-${p}`}
            >
              <Text weight="semibold" className="flex-1">
                {label}
              </Text>
              <Text
                variant="small"
                tone="muted"
                tabular
                tight
                maxFontSizeMultiplier={LABEL_MAX_SCALE}
              >
                {time}
              </Text>
              <PickedMark on={on} multi />
            </PressableScale>
          );
        })}
        <Text variant="small" tone="muted" fullWidth className="self-stretch text-center">
          {t(chosen.length ? 'onboarding.remindNote' : 'onboarding.remindNone')}
        </Text>
      </View>
    </Page>
  );
}
