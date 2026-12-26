import { calcPrayerTimesForDay } from '@bustandeen/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { questionTitle } from '@/features/hijri/logic/askText';
import { readComingQuestions, useHijriRev } from '@/features/hijri/store';
import type { StoredPlace } from '@/features/place/logic/places';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { useLang } from '@/features/settings/langStore';
import { setReminders } from '@/platform/reminders';

import { planMonthReminders } from '../logic/monthReminder';
import { useMonthReminder } from '../store';

/** Maghrib at the saved place, worked out on the phone (rule 6). */
const maghribAt = (place: StoredPlace) => (day: string) => {
  try {
    const { maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, day);
    return Number.isNaN(+maghrib) ? null : maghrib;
  } catch {
    return null;
  }
};

/**
 * Keeps the phone's waiting reminders to say when a month began right. Mounted once at the root. Worked out again when the
 * app starts or comes back, and when the choice, the place, the prayer settings, the language or anything the Hijri date
 * depends on (an answer, a closed question, the entered announcements) changes.
 */
export function MonthReminders(): null {
  const { t } = useTranslation();
  const lang = useLang();
  const on = useMonthReminder();
  const place = useSavedPlace();
  const placeVersion = usePlaceVersion();
  const prayerRev = usePrayerSettingsRev();
  const hijriRev = useHijriRev();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const at = new Date();
    const planned =
      on && place ? planMonthReminders(at, readComingQuestions(at), maghribAt(place)) : [];
    setReminders(
      'month',
      planned.map((r) => ({
        id: r.id,
        fireAt: r.fireAt,
        title: questionTitle(r.question, lang, t),
        body: t('hijriAsk.remindBody'),
      })),
      { channelName: t('hijriAsk.remindChannel') }
    ).catch((e: unknown) =>
      console.error('Month reminders not set', e instanceof Error ? e.name : 'unknown')
    );
    // `now` and the versions are signals only: what they stand for is read from storage, outside React.
  }, [on, place, t, lang, now, placeVersion, prayerRev, hijriRev]);
  return null;
}
