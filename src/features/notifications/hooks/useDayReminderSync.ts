import { calcPrayerTimesForDay, fastDate } from '@bustandeen/core';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { readHijriInputs } from '@/features/hijri/logic/inputs';
import { isAnnounced, noFastSuggested, openRamadan } from '@/features/hijri/logic/openDay';
import { useHijriRev } from '@/features/hijri/store';
import type { StoredPlace } from '@/features/place/logic/places';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { useLang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { prefStore } from '@/lib/prefs';
import { setReminders } from '@/platform/reminders';

import { planDayReminders, type DayFacts, type PlannedDayReminder } from '../logic/dayReminders';
import { reminderDays } from '../logic/dayLevel';
import { useDayReminders } from '../store';

/** The day as the reminders need it, with its times at the saved place, worked out on the phone (rule 6). */
function factsAt(place: StoredPlace, today: string): (day: string) => DayFacts {
  const inputs = readHijriInputs(prefStore);
  const levelOf = reminderDays(prefStore);
  const odd = new Map(
    openRamadan(today, inputs)
      .days.filter((d) => d.isLastTen && d.isOdd)
      .map((d) => [d.date, d.dayNumber])
  );
  return (day) => {
    const { rule, level } = levelOf(day);
    let times: DayFacts['times'] = null;
    try {
      const { fajr, maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      if (!Number.isNaN(+fajr) && !Number.isNaN(+maghrib)) times = { fajr, maghrib };
    } catch {
      // No times where the sun does not rise or set.
    }
    return {
      level,
      monThu:
        rule.recommended.includes('mon_thu') &&
        rule.cautions.length === 0 &&
        !noFastSuggested(inputs, day),
      oddNight: odd.get(day) ?? null,
      haram: rule.haram ?? null,
      announced: isAnnounced(inputs, day),
      times,
    };
  };
}

function useWords(): (r: PlannedDayReminder) => { title: string; body: string } {
  const { t } = useTranslation();
  const lang = useLang();
  return (r) => {
    switch (r.kind) {
      case 'monday':
      case 'thursday':
        return { title: t(`app.dayReminders.${r.kind}`), body: t('app.dayReminders.fastBody') };
      case 'oddNight':
        return {
          title: t('ramadan.tonightOddNight', { night: digits(r.night, lang) }),
          body: t('app.dayReminders.byYourDate'),
        };
      case 'maybeEid':
        return { title: t('app.dayReminders.maybeEid'), body: t('app.dayReminders.followLocal') };
      default: {
        const name = t(r.eid === 'eid_fitr' ? 'app.dayReminders.fitr' : 'app.dayReminders.adha');
        return {
          title: t(
            r.kind === 'eidToday' ? 'app.dayReminders.eidToday' : 'app.dayReminders.eidTomorrow',
            { eid: name }
          ),
          body: t('app.dayReminders.eidBody'),
        };
      }
    }
  };
}

/**
 * Keeps the phone's waiting reminders for Mondays and Thursdays, the odd nights and Eid right. Mounted once at the root.
 * Worked out again when the app starts or comes back, and when a choice, the place, the prayer settings, the language or
 * anything the Hijri date depends on changes.
 */
export function DayReminders(): null {
  const { t } = useTranslation();
  const lang = useLang();
  const { monThu, oddNights, eid } = useDayReminders();
  const place = useSavedPlace();
  const placeVersion = usePlaceVersion();
  const prayerRev = usePrayerSettingsRev();
  const hijriRev = useHijriRev();
  const words = useWords();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const at = new Date();
    const today = fastDate(at);
    const planned =
      (monThu || oddNights || eid) && place
        ? planDayReminders({
            now: at,
            today,
            settings: { monThu, oddNights, eid },
            factsOf: factsAt(place, today),
          })
        : [];
    setReminders(
      'days',
      planned.map((r) => ({ id: r.id, fireAt: r.fireAt, ...words(r) })),
      { channelName: t('app.dayReminders.channel') }
    ).catch((e: unknown) =>
      console.error('Day reminders not set', e instanceof Error ? e.name : 'unknown')
    );
    // `now` and the versions are signals only: what they stand for is read from storage, outside React. `words` follows
    // the language.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [monThu, oddNights, eid, place, t, lang, now, placeVersion, prayerRev, hijriRev]);
  return null;
}
