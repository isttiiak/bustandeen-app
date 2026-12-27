import {
  calcPrayerTimesForDay,
  fastDate,
  fastingDay,
  formatTime,
  resolveHijriDay,
  type HijriYmd,
} from '@bustandeen/core';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/store';
import { historySpan } from '@/features/fasting/hooks/useFastingReads';
import { useFastHistory, useFastingWrites } from '@/features/fasting/hooks/useFastingWrites';
import { historyAsShown } from '@/features/fasting/logic/writes';
import { earlyEid } from '@/features/hijri/logic/answers';
import { readDisputedEid, readHijriInputs, readUnsettledEid } from '@/features/hijri/logic/inputs';
import { openDay } from '@/features/hijri/logic/openDay';
import { useHijriRev } from '@/features/hijri/store';
import type { StoredPlace } from '@/features/place/logic/places';
import { usePlaceVersion, useSavedPlace } from '@/features/place/store';
import { usePrayerSettingsRev } from '@/features/prayer-times/settingsStore';
import { useLang } from '@/features/settings/langStore';
import { noonOf } from '@/lib/days';
import { digits } from '@/lib/format';
import { prefStore } from '@/lib/prefs';
import { setReminders } from '@/platform/reminders';

import {
  isReminderOff,
  planFastingReminders,
  type FastDayFacts,
  type ReminderLevel,
} from '../logic/fastingReminders';
import { useReminderPermissions, useReminderSettings } from '../store';

const TITLE = {
  known: { suhoor: 'fasting.notifySuhoor', iftar: 'fasting.notifyIftar' },
  thirtieth: { suhoor: 'fasting.notifySuhoor30', iftar: 'fasting.notifyIftar30' },
  fastOrEid: { suhoor: 'fasting.notifySuhoorIf', iftar: 'fasting.notifyIftarIf' },
} as const;

/** What kind of day a fast date is for the person's Hijri settings, and its times at the saved place, worked out
 *  on the phone (rule 6). */
function factsAt(place: StoredPlace): (day: string) => FastDayFacts {
  const inputs = readHijriInputs(prefStore);
  const unsettled = readUnsettledEid(prefStore);
  const disputed = readDisputedEid(prefStore);
  const levelOn = (day: string, hijri: HijriYmd): ReminderLevel => {
    const open = openDay(inputs, day);
    if (open) return open;
    const { level } = fastingDay(hijri, noonOf(day).getDay());
    // Eid only if the month began a day before Umm al-Qura's. In Ramadan most people fast that day, so the reminder says
    // "if" (owner, 2026-12-27); outside it there is none.
    const early = level === 'haram' ? null : earlyEid(inputs, day);
    if (early === 'fitr' && level === 'ramadan' && !disputed(day)) return 'fastOrEid';
    // May be Eid although the person's dates say otherwise: nothing asks for a fast.
    return early || unsettled(day) ? 'maybeEid' : level;
  };
  return (day) => {
    const { hijri } = resolveHijriDay({ ...inputs, day });
    const level = levelOn(day, hijri);
    try {
      const { sehri, maghrib } = calcPrayerTimesForDay(place.latitude, place.longitude, day);
      const known = !Number.isNaN(+sehri) && !Number.isNaN(+maghrib);
      return { level, times: known ? { sehri, maghrib } : null };
    } catch {
      return { level, times: null };
    }
  };
}

/**
 * Keeps the phone's waiting suhoor and iftar reminders right (P7-10). Mounted once at the root. Worked out again when
 * the app starts or comes back, and when the choice, the place, the prayer settings, the Hijri date (choice or moon
 * records), the logged fasts, the language or what the phone allows change.
 */
export function useFastingReminderSync(): void {
  const { t } = useTranslation();
  const lang = useLang();
  const { suhoor, iftar } = useReminderSettings();
  const allowed = useReminderPermissions();
  const exact = allowed?.exact;
  const place = useSavedPlace();
  const placeVersion = usePlaceVersion();
  const prayerRev = usePrayerSettingsRev();
  const hijriRev = useHijriRev();
  const { status } = useAuth();
  const on = suhoor > 0 || iftar;

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow(new Date());
    });
    return () => sub.remove();
  }, []);

  // Today and tomorrow: a fast can be logged no further ahead.
  const signedIn = status === 'signed_in';
  const fasts = useFastHistory(1, on && signedIn, now);
  const { ops } = useFastingWrites();
  const failed = signedIn && fasts.isError && fasts.data === undefined;
  const logs = useMemo(() => {
    if (!signedIn) return undefined;
    if (!failed) return fasts.data;
    // Offline and never read on this phone: the fasts logged here are still known.
    const { from, to } = historySpan(1, fastDate(now));
    return historyAsShown([], ops, from, to);
  }, [signedIn, failed, fasts.data, ops, now]);
  /** Days whose fast was removed or broken here, not yet on the server. */
  const changed = useMemo(() => {
    const m = new Map<string, 'removed' | 'broken'>();
    for (const o of ops) {
      if (o.kind === 'clear') m.set(o.body.date, 'removed');
      else if (o.kind === 'log' && o.body.status === 'broken') m.set(o.body.date, 'broken');
    }
    return m;
  }, [ops]);
  // Before the fasts are read, planning would take away the reminders of the logged ones.
  const ready = status !== 'loading' && (!signedIn || logs !== undefined);

  useEffect(() => {
    if (on && (!ready || exact === undefined)) return;
    const at = new Date();
    const settings = { suhoor, iftar };
    const factsOf = place ? factsAt(place) : null;
    const planned =
      on && factsOf && exact !== undefined
        ? planFastingReminders({
            now: at,
            today: fastDate(at),
            settings,
            exact,
            logs: logs ?? [],
            factsOf,
          })
        : [];
    setReminders(
      'fasting',
      planned.map((r) => ({
        id: r.id,
        fireAt: r.fireAt,
        title: t(TITLE[r.onlyIf ?? 'known'][r.kind], {
          time: digits(formatTime(r.at), lang),
        }),
        body: r.onlyIf && r.kind === 'suhoor' ? t('fasting.notifySuhoor30Body') : undefined,
      })),
      {
        channelName: t('fasting.remindersTitle'),
        // The fasts could not be read: a reminder not in the plan stays, unless it is known to be wrong.
        keep:
          on && factsOf && failed
            ? (id) => !isReminderOff(id, settings, (d) => factsOf(d).level, changed)
            : undefined,
      }
    ).catch((e: unknown) =>
      console.error('Reminders not set', e instanceof Error ? e.name : 'unknown')
    );
  }, [
    on,
    ready,
    suhoor,
    iftar,
    exact,
    place,
    logs,
    failed,
    changed,
    t,
    lang,
    // Signals only: what they stand for is read from storage, outside React.
    now,
    placeVersion,
    prayerRev,
    hijriRev,
  ]);
}

/** The sync as a component, for the root layout: it needs the query client and the language. */
export function FastingReminders(): null {
  useFastingReminderSync();
  return null;
}
