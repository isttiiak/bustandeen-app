// The Prayer Times page's words, keyed by core's ids. Every time on the page comes from core (`dayTimeline`,
// `getCurrentAndNextPrayer`, `getPrayerEndTime`, `calcPrayerTimesForDay`): nothing is worked out here. The words
// and links are the website's (`frontend/src/components/prayerTimes/timeline.ts`), verbatim, under its i18n keys.

import {
  getNight,
  getPrayerFinalEndTime,
  type DayTimelineEntry,
  type DayTimelineForbiddenId,
  type DayTimelineNaflId,
  type DayTimelinePrayerId,
  type PrayerTimesResult,
  type SavedPlace,
} from '@bustandeen/core';

import type { IconName } from '@/ui/Icon';

export interface WindowWords {
  label: string;
  note: string;
  hadith: string;
  url: string;
}

export const PRAYER_NAME_KEY: Record<DayTimelinePrayerId, string> = {
  fajr: 'prayerTimes.fajr',
  dhuhr: 'prayerTimes.dhuhr',
  asr: 'prayerTimes.asr',
  maghrib: 'prayerTimes.maghrib',
  isha: 'prayerTimes.isha',
};

export const FORBIDDEN_WORDS: Record<DayTimelineForbiddenId, WindowWords> = {
  'forbidden-sunrise': {
    label: 'prayerTimes.forbiddenSunrise',
    note: 'prayerTimes.forbiddenSunriseNote',
    hadith: 'prayerTimes.forbiddenSunriseHadith',
    url: 'https://sunnah.com/bukhari:586',
  },
  'forbidden-zenith': {
    label: 'prayerTimes.forbiddenZenith',
    note: 'prayerTimes.forbiddenZenithNote',
    hadith: 'prayerTimes.forbiddenZenithHadith',
    url: 'https://sunnah.com/muslim:831',
  },
  'forbidden-sunset': {
    label: 'prayerTimes.forbiddenSunset',
    note: 'prayerTimes.forbiddenSunsetNote',
    hadith: 'prayerTimes.forbiddenSunsetHadith',
    url: 'https://sunnah.com/muslim:831',
  },
};

export const NAFL_WORDS: Record<
  DayTimelineNaflId,
  WindowWords & { arabic: string; icon: IconName }
> = {
  'ishraq-duha': {
    label: 'prayerTimes.ishraqDuha',
    note: 'prayerTimes.ishraqDuhaNote',
    hadith: 'prayerTimes.ishraqDuhaHadith',
    url: 'https://sunnah.com/tirmidhi:586',
    arabic: 'صلاة الإشراق / صلاة الضحى',
    icon: 'sun',
  },
  awwabin: {
    label: 'prayerTimes.awwabin',
    note: 'prayerTimes.awwabinNote',
    hadith: 'prayerTimes.awwabinHadith',
    url: 'https://sunnah.com/ibnmajah:1167',
    arabic: 'صلاة الأوابين',
    icon: 'moon',
  },
  tahajjud: {
    label: 'prayerTimes.tahajjud',
    note: 'prayerTimes.tahajjudNote',
    hadith: 'prayerTimes.tahajjudHadith',
    url: 'https://sunnah.com/bukhari:1145',
    arabic: 'صلاة التهجد',
    icon: 'moon',
  },
};

/** The page's sources list (website `PrayerSources.tsx`): citations as the website writes them. */
export const SOURCE_REFS: { key: string; label: string; refs: { cite: string; url: string }[] }[] =
  [
    {
      key: 'forbidden',
      label: 'prayerTimes.sourcesForbiddenLabel',
      refs: [
        { cite: 'Ṣaḥīḥ al-Bukhārī 581, 585, 586', url: 'https://sunnah.com/bukhari:581' },
        { cite: 'Ṣaḥīḥ Muslim 831', url: 'https://sunnah.com/muslim:831' },
      ],
    },
    {
      key: 'ishraq',
      label: 'prayerTimes.sourcesIshraqLabel',
      refs: [
        {
          cite: 'Tirmidhī 586 (ḥasan, al-Albānī; ḍaʿīf, Darussalam)',
          url: 'https://sunnah.com/tirmidhi:586',
        },
        { cite: 'Ṣaḥīḥ Muslim 719', url: 'https://sunnah.com/muslim:719' },
      ],
    },
    {
      key: 'awwabin',
      label: 'prayerTimes.sourcesAwwabinLabel',
      refs: [{ cite: 'Ibn Mājah 1167 (very weak)', url: 'https://sunnah.com/ibnmajah:1167' }],
    },
    {
      key: 'tahajjud',
      label: 'prayerTimes.sourcesTahajjudLabel',
      refs: [
        { cite: 'Ṣaḥīḥ al-Bukhārī 1145', url: 'https://sunnah.com/bukhari:1145' },
        { cite: 'Ṣaḥīḥ Muslim 758, 1163', url: 'https://sunnah.com/muslim:758' },
      ],
    },
  ];

/** Core's entries with the later end of the two prayers that have one, all day (website `timeline.ts`): ʿAṣr at sunset, ʿIshāʾ
 *  at the Fajr that closes the night. Far north in summer ʿIshāʾ can begin after the middle of the night: Fajr is then its
 *  only end. */
export function withFinalEnds(
  entries: readonly DayTimelineEntry[],
  times: PrayerTimesResult,
  place: SavedPlace,
  now: Date
): DayTimelineEntry[] {
  return entries.map((e) => {
    if (e.kind !== 'prayer' || (e.id !== 'asr' && e.id !== 'isha')) return e;
    const final =
      e.id === 'asr' ? getPrayerFinalEndTime('asr', times, place) : getNight(times, place, now).end;
    return { ...e, finalEndTime: final > e.endTime ? final : undefined };
  });
}

/** A stable key for an entry (expanded state, React keys). */
export const entryKey = (e: DayTimelineEntry): string => `${e.kind}-${e.id}`;

/** When an entry is over: a prayer or event once it has begun (as the website), a window once it has ended. */
export function isPast(e: DayTimelineEntry, now: Date): boolean {
  const t = e.kind === 'prayer' || e.kind === 'event' ? e.time : e.end;
  return now.getTime() > t.getTime();
}

/** A forbidden or nafl window that contains `now`. */
export function isOpen(e: DayTimelineEntry, now: Date): boolean {
  return (e.kind === 'forbidden' || e.kind === 'nafl') && now >= e.start && now < e.end;
}
