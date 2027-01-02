import {
  calcPrayerTimesForDay,
  foreignPlaceZone,
  formatTime,
  getNight,
  getPrayerEndTime,
  prayerDate,
} from '@bustandeen/core';
import type { TFunction } from 'i18next';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import type { StoredPlace } from '@/features/place/logic/places';
import { placeShortLabel } from '@/features/place/logic/placeLabel';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { PRAYER_NAME_KEY } from '@/features/prayer-times/logic/timeline';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { useLang, type Lang } from '@/features/settings/langStore';
import { digits } from '@/lib/format';
import { onRemindersSet, setReminders, waitingReminders } from '@/platform/reminders';

import {
  planPrayerReminders,
  prayerReminderDays,
  PRAYERS,
  type Prayer,
} from '../logic/prayerReminders';
import { usePrayerReminders, useReminderPermissions } from '../store';

/** The five times of a prayer date at the saved place, worked out on the phone (rule 6). */
export const prayerTimesAt =
  (place: StoredPlace) =>
  (day: string): Record<Prayer, Date | null> => {
    const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    try {
      const times = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      const known = PRAYERS.map((p) => [p, Number.isNaN(+times[p]) ? null : times[p]] as const);
      return { ...none, ...Object.fromEntries(known) };
    } catch {
      return none;
    }
  };

/** When a prayer's time ends (core). Two have a better part before it: Isha, better before the middle of the
 *  night, ends at Fajr (its sources do not call that part "best": core CHANGELOG 0.20.0); Asr, best until the disliked last
 *  minutes, ends at sunset, as Home counts it (`KAZA_AFTER` in `todayTimeline.ts`). */
export interface PrayerEnd {
  end: Date;
  /** Asr. */
  best?: Date;
  /** Isha. */
  better?: Date;
}

/** The ends of a prayer date at the saved place; null where the sun gives none after the start. */
export const prayerEndsAt =
  (place: StoredPlace) =>
  (day: string): Record<Prayer, PrayerEnd | null> => {
    const none = { fajr: null, dhuhr: null, asr: null, maghrib: null, isha: null };
    try {
      const times = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      const endOf = (p: Prayer): PrayerEnd | null => {
        const first = getPrayerEndTime(p, times, place);
        const end = p === 'isha' ? getNight(times, place).end : p === 'asr' ? times.sunset : first;
        // Also true for a time that is not one.
        const none = (at: Date) => !(+at > +times[p]);
        if (none(end) || (p === 'isha' && none(first))) return null;
        if (!(first < end) || none(first)) return { end };
        return p === 'isha' ? { better: first, end } : { best: first, end };
      };
      return { ...none, ...Object.fromEntries(PRAYERS.map((p) => [p, endOf(p)])) };
    } catch {
      return none;
    }
  };

interface DayAhead {
  times: Record<Prayer, Date | null>;
  ends: Record<Prayer, PrayerEnd | null>;
}

/** The times of every day the plan looks at. Sixty days take a phone a second or two, so they are worked out a few at a
 *  time: the screen that changed the place or the method moves first. Null once `wanted` says no. */
async function timesAhead(
  place: StoredPlace,
  from: string,
  wanted: () => boolean
): Promise<Map<string, DayAhead> | null> {
  const timesOf = prayerTimesAt(place);
  const endsOf = prayerEndsAt(place);
  const out = new Map<string, DayAhead>();
  let since = -Infinity;
  for (const day of prayerReminderDays(from)) {
    if (performance.now() - since > 8) {
      await new Promise((r) => setTimeout(r, 0));
      if (!wanted()) return null;
      since = performance.now();
    }
    out.set(day, { times: timesOf(day), ends: endsOf(day) });
  }
  return out;
}

/** "Asr, 03:49 PM": the name and the time it begins; when it ends stands under it (`prayerEndText`). */
export function prayerReminderTitle(
  r: { prayer: Prayer; fireAt: Date; friday: boolean },
  place: StoredPlace,
  lang: Lang,
  t: TFunction
): string {
  const name = r.friday ? t('prayerReminders.friday') : t(PRAYER_NAME_KEY[r.prayer]);
  const time = digits(formatTime(r.fireAt), lang);
  // The phone's clock is on another zone, and the time is the place's: say whose time it is.
  const zone = foreignPlaceZone(r.fireAt);
  return zone
    ? t('prayerReminders.notifyAt', { name, time, place: placeShortLabel(place, zone, lang) })
    : t('prayerReminders.notify', { name, time });
}

/** "Ends 5:21 PM"; for Asr "Best until 4:59 PM, ends at sunset 5:16 PM" (as on Home), for Isha "Better before 11:22 PM, ends 5:17 AM". */
export function prayerEndText(ends: PrayerEnd, lang: Lang, t: TFunction): string {
  const time = digits(formatTime(ends.end), lang);
  const at = (d: Date) => digits(formatTime(d), lang);
  if (ends.best) return t('home.asrBestUntil', { best: at(ends.best), sunset: time });
  if (ends.better) return t('prayerReminders.endsBetter', { best: at(ends.better), time });
  return t('prayerReminders.ends', { time });
}

const iftarDaysWaiting = async (): Promise<string> =>
  (await waitingReminders('fasting'))
    .filter((id) => id.endsWith('-iftar'))
    .map((id) => id.slice(0, 10))
    .sort()
    .join();

/**
 * Keeps the phone's waiting reminders of the five prayers right. Mounted once at the root. Worked out again when the app
 * starts or comes back, and when the choice, the place, the prayer settings, the language, what the phone allows or the
 * waiting iftar reminders change.
 */
export function PrayerReminders(): null {
  const { t } = useTranslation();
  const lang = useLang();
  const { on, prayers } = usePrayerReminders();
  const allowed = useReminderPermissions();
  const exact = allowed?.exact;
  /** Turned off in the phone's settings: no alarms for reminders nobody would see. */
  const shown = allowed?.notifications === 'granted' && !allowed.muted.prayer;
  const place = useSavedPlace();
  const placeVersion = usePlaceVersion();
  const prayerRev = usePrayerSettingsRev();
  const [now, setNow] = useState(() => new Date());
  /** The days with a waiting iftar reminder, as one string, so that only a change plans again; null until read. */
  const [iftar, setIftar] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const read = () =>
      void iftarDaysWaiting()
        // Not known: Maghrib's own reminder comes, which at worst doubles one.
        .catch(() => '')
        .then((d) => live && setIftar(d));
    read();
    const off = onRemindersSet((group) => {
      if (group === 'fasting') read();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => {
      live = false;
      off();
      sub.remove();
    };
  }, []);

  // With the iftar reminders turned off in the phone's settings, Maghrib's own must come.
  const iftarDays = allowed?.muted.fasting ? '' : iftar;
  useEffect(() => {
    if (on && (exact === undefined || iftarDays === null)) return;
    let live = true;
    void (async () => {
      const at = new Date();
      const from = prayerDate(at);
      const wanted = on && shown && place;
      const times = wanted ? await timesAhead(place, from, () => live) : null;
      // Something changed meanwhile: the newer run sets them.
      if (!live) return;
      const planned = times
        ? planPrayerReminders({
            now: at,
            from,
            prayers,
            timesOf: (day) => times.get(day)!.times,
            iftarDays: new Set(iftarDays ? iftarDays.split(',') : []),
          })
        : [];
      await setReminders(
        'prayer',
        place
          ? planned.map((r) => {
              const ends = times?.get(r.id.slice(0, 10))?.ends[r.prayer];
              return {
                id: r.id,
                fireAt: r.fireAt,
                title: prayerReminderTitle(r, place, lang, t),
                body:
                  [
                    ends && prayerEndText(ends, lang, t),
                    r.last ? t('prayerReminders.lastDay') : null,
                  ]
                    .filter(Boolean)
                    .join('\n') || undefined,
              };
            })
          : [],
        { channelName: t('prayerReminders.title'), unlessSet: { exact: exact === true } }
      );
    })().catch((e: unknown) =>
      console.error('Prayer reminders not set', e instanceof Error ? e.name : 'unknown')
    );
    return () => {
      live = false;
    };
    // `now` and the versions are signals only: what they stand for is read from storage, outside React.
  }, [on, shown, prayers, exact, iftarDays, place, t, lang, now, placeVersion, prayerRev]);
  return null;
}
